import { and, desc, eq, inArray } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, NotFoundError } from "../../builder";
import {
    accountingActorClaims,
    accountingDb,
    type ActorClaimStatus,
} from "../../core/database/accounting-db";
import { resolveActivePaydayCycle } from "./formula.service";
import { tvEventService } from "./tv-event.service";

export interface ActorClaimItem {
    id: string;
    period_key: string;
    debtor_user_id: string | null;
    debtor_label: string;
    creditor_scope: string;
    creditor_label: string;
    source_journal_id: string | null;
    source_bill_id: string | null;
    target_budget_coa_id: string | null;
    title: string;
    amount: number;
    status: ActorClaimStatus;
    pic_user_id: string | null;
    note: string | null;
    settled_on: Date | string | null;
    created_on: Date | string;
}

export function computeClaimSummary(claims: Array<Pick<ActorClaimItem, "debtor_label" | "creditor_label" | "amount" | "status">>) {
    const active = claims.filter((c) => c.status !== "SETTLED");
    let istriOwesFamily = 0;
    let suamiOwesIstri = 0;
    let draftCount = 0;

    for (const c of active) {
        if (c.status === "DRAFT") draftCount += 1;
        const d = c.debtor_label.toLowerCase();
        const cr = c.creditor_label.toLowerCase();
        if (d === "istri" && (cr.includes("keluarga") || cr.includes("mega") || cr.includes("suami"))) {
            istriOwesFamily += c.amount;
        } else if (d === "suami" && cr === "istri") {
            suamiOwesIstri += c.amount;
        }
    }

    return {
        istri_owes_family: istriOwesFamily,
        suami_owes_istri: suamiOwesIstri,
        net_istri_minus_suami: istriOwesFamily - suamiOwesIstri,
        draft_count: draftCount,
        active_count: active.length,
    };
}

export const actorClaimService = {
    async listClaims(params: {
        familyCode?: string;
        periodKey?: string;
        isFamilyAdmin?: boolean;
    }) {
        const familyCode = params.familyCode ?? "FAM_RAYHAN";
        const periodKey = params.periodKey ?? resolveActivePaydayCycle().cycle_key;

        const rows = await accountingDb
            .select()
            .from(accountingActorClaims)
            .where(
                and(
                    eq(accountingActorClaims.familyCode, familyCode),
                    eq(accountingActorClaims.periodKey, periodKey),
                ),
            )
            .orderBy(desc(accountingActorClaims.createdOn));

        const mapped: ActorClaimItem[] = rows.map((r) => ({
            id: r.id,
            period_key: r.periodKey,
            debtor_user_id: r.debtorUserId,
            debtor_label: r.debtorLabel,
            creditor_scope: r.creditorScope,
            creditor_label: r.creditorLabel,
            source_journal_id: r.sourceJournalId,
            source_bill_id: r.sourceBillId,
            target_budget_coa_id: r.targetBudgetCoaId,
            title: r.title,
            amount: Number(r.amount),
            status: r.status,
            pic_user_id: r.picUserId,
            note: r.note,
            settled_on: r.settledOn,
            created_on: r.createdOn,
        }));

        const visible = params.isFamilyAdmin
            ? mapped
            : mapped.filter((c) => c.status !== "DRAFT");

        return {
            period_key: periodKey,
            claims: visible,
            summary: computeClaimSummary(mapped),
        };
    },

    async createClaim(params: {
        familyCode: string;
        periodKey?: string;
        debtorUserId?: string | null;
        debtorLabel: string;
        creditorScope: string;
        creditorLabel: string;
        sourceJournalId?: string | null;
        sourceBillId?: string | null;
        targetBudgetCoaId?: string | null;
        title: string;
        amount: number;
        status?: ActorClaimStatus;
        picUserId?: string | null;
        note?: string | null;
    }) {
        if (params.amount <= 0) {
            throw new BadRequestError("Nominal klaim harus lebih dari 0.");
        }
        const id = `clm_${ulid()}`;
        const periodKey = params.periodKey ?? resolveActivePaydayCycle().cycle_key;

        await accountingDb.insert(accountingActorClaims).values({
            id,
            familyCode: params.familyCode,
            periodKey,
            debtorUserId: params.debtorUserId ?? null,
            debtorLabel: params.debtorLabel,
            creditorScope: params.creditorScope,
            creditorLabel: params.creditorLabel,
            sourceJournalId: params.sourceJournalId ?? null,
            sourceBillId: params.sourceBillId ?? null,
            targetBudgetCoaId: params.targetBudgetCoaId ?? null,
            title: params.title.trim(),
            amount: Math.round(params.amount),
            status: params.status ?? "DRAFT",
            picUserId: params.picUserId ?? null,
            note: params.note?.trim() || null,
        });

        return { id, period_key: periodKey, status: params.status ?? "DRAFT" };
    },

    async updateClaimStatus(params: {
        id: string;
        familyCode: string;
        status: ActorClaimStatus;
        note?: string;
    }) {
        const [existing] = await accountingDb
            .select()
            .from(accountingActorClaims)
            .where(
                and(
                    eq(accountingActorClaims.id, params.id),
                    eq(accountingActorClaims.familyCode, params.familyCode),
                ),
            );
        if (!existing) {
            throw new NotFoundError("Klaim tidak ditemukan.");
        }

        await accountingDb
            .update(accountingActorClaims)
            .set({
                status: params.status,
                note: params.note ?? existing.note,
                settledOn: params.status === "SETTLED" ? new Date() : existing.settledOn,
            })
            .where(eq(accountingActorClaims.id, params.id));

        await tvEventService.emitSafe({
            familyCode: params.familyCode,
            eventType: "DATA_UPDATED",
            payload: { source: "ACTOR_CLAIM", claim_id: params.id, status: params.status },
        });

        return { id: params.id, status: params.status };
    },

    async netOffClaims(params: {
        familyCode: string;
        claimIds: string[];
        note?: string;
    }) {
        if (!params.claimIds.length) {
            throw new BadRequestError("Pilih minimal 1 klaim untuk di-net-off.");
        }
        await accountingDb
            .update(accountingActorClaims)
            .set({
                status: "SETTLED",
                settledOn: new Date(),
                note: params.note?.trim() || "Diselesaikan via Net-Off lintas aktor",
            })
            .where(
                and(
                    eq(accountingActorClaims.familyCode, params.familyCode),
                    inArray(accountingActorClaims.id, params.claimIds),
                ),
            );

        return { settled_count: params.claimIds.length };
    },
};
