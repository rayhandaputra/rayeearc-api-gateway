import { and, asc, desc, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, NotFoundError } from "../../builder";
import { accountingDb, moneyFeatureNotes } from "../../core/database/accounting-db";

export interface FeatureNoteItem {
    id: string;
    title: string;
    detail: string | null;
    category: string;
    is_done: boolean;
    created_on: string;
    modified_on: string;
}

function mapRow(r: typeof moneyFeatureNotes.$inferSelect): FeatureNoteItem {
    return {
        id: r.id,
        title: r.title,
        detail: r.detail ?? null,
        category: r.category,
        is_done: r.isDone,
        created_on: r.createdOn.toISOString(),
        modified_on: r.modifiedOn.toISOString(),
    };
}

export const featureNoteService = {
    async list(familyCode = "FAM_RAYHAN"): Promise<FeatureNoteItem[]> {
        const rows = await accountingDb
            .select()
            .from(moneyFeatureNotes)
            .where(eq(moneyFeatureNotes.familyCode, familyCode))
            .orderBy(asc(moneyFeatureNotes.isDone), desc(moneyFeatureNotes.createdOn));

        return rows.map(mapRow);
    },

    async create(input: {
        familyCode?: string;
        title: string;
        detail?: string | null;
        category?: string;
        createdByUserId?: string | null;
    }): Promise<FeatureNoteItem> {
        const cleanTitle = input.title.trim();
        if (!cleanTitle) {
            throw new BadRequestError("Judul catatan fitur wajib diisi");
        }
        const [created] = await accountingDb
            .insert(moneyFeatureNotes)
            .values({
                id: `mfn_${ulid()}`,
                familyCode: input.familyCode ?? "FAM_RAYHAN",
                title: cleanTitle.slice(0, 255),
                detail: input.detail?.trim() || null,
                category: (input.category?.trim() || "Keuangan").slice(0, 64),
                isDone: false,
                createdByUserId: input.createdByUserId ?? null,
            })
            .returning();

        return mapRow(created!);
    },

    async update(
        id: string,
        familyCode: string,
        patch: {
            title?: string;
            detail?: string | null;
            category?: string;
            is_done?: boolean;
        },
    ): Promise<FeatureNoteItem> {
        const [updated] = await accountingDb
            .update(moneyFeatureNotes)
            .set({
                ...(patch.title !== undefined ? { title: patch.title.trim().slice(0, 255) } : {}),
                ...(patch.detail !== undefined ? { detail: patch.detail?.trim() || null } : {}),
                ...(patch.category !== undefined
                    ? { category: (patch.category.trim() || "Keuangan").slice(0, 64) }
                    : {}),
                ...(patch.is_done !== undefined ? { isDone: patch.is_done } : {}),
                modifiedOn: new Date(),
            })
            .where(
                and(eq(moneyFeatureNotes.id, id), eq(moneyFeatureNotes.familyCode, familyCode)),
            )
            .returning();

        if (!updated) {
            throw new NotFoundError("Catatan fitur tidak ditemukan");
        }
        return mapRow(updated);
    },

    async remove(id: string, familyCode: string) {
        const [deleted] = await accountingDb
            .delete(moneyFeatureNotes)
            .where(
                and(eq(moneyFeatureNotes.id, id), eq(moneyFeatureNotes.familyCode, familyCode)),
            )
            .returning({ id: moneyFeatureNotes.id });

        if (!deleted) {
            throw new NotFoundError("Catatan fitur tidak ditemukan");
        }
        return { id: deleted.id, deleted: true };
    },
};
