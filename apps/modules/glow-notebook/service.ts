import { BadRequestError, ForbiddenError, NotFoundError } from "../../builder";
import { softDeleteRecordById, updateRecordById } from "../../shared";
import { GlowNotebookGroupModel, GlowNotebookPageModel } from "./model";

export interface NotebookGroupNode {
    id: string;
    section: string;
    parent_id: string | null;
    name: string;
    sort_order: number;
}

/**
 * Validates max depth (2 group levels under a section) and prevents self/descendant cycles.
 */
export function validateGroupHierarchy(params: {
    groups: NotebookGroupNode[];
    movingGroupId?: string;
    targetSection: string;
    targetParentId: string | null;
}): { ok: true; resolvedSection: string } | { ok: false; error: string } {
    const { groups, movingGroupId, targetSection, targetParentId } = params;
    const byId = new Map(groups.map((g) => [g.id, g]));

    if (!targetParentId) {
        // Level 1 group under section: if movingGroupId has children, it stays <= 2 levels.
        return { ok: true, resolvedSection: targetSection };
    }

    if (movingGroupId && targetParentId === movingGroupId) {
        return { ok: false, error: "Grup tidak boleh dipindahkan ke dalam dirinya sendiri." };
    }

    const parent = byId.get(targetParentId);
    if (!parent) {
        return { ok: false, error: "Grup tujuan tidak ditemukan." };
    }

    // Max 2 levels: parent itself must be level 1 (parent.parent_id === null)
    if (parent.parent_id !== null) {
        return { ok: false, error: "Maksimal 2 level grup di bawah section." };
    }

    // Cycle & descendant depth check when moving an existing group
    if (movingGroupId) {
        let cursor: string | null = targetParentId;
        while (cursor) {
            if (cursor === movingGroupId) {
                return { ok: false, error: "Grup tidak boleh dipindahkan ke turunannya sendiri." };
            }
            cursor = byId.get(cursor)?.parent_id ?? null;
        }
        const hasChildren = groups.some((g) => g.parent_id === movingGroupId);
        if (hasChildren) {
            return {
                ok: false,
                error: "Grup yang memiliki sub-grup tidak bisa menjadi sub-grup (maksimal 2 level).",
            };
        }
    }

    return { ok: true, resolvedSection: parent.section };
}

function mapGroup(plain: Record<string, unknown>): NotebookGroupNode {
    return {
        id: String(plain.id),
        section: String(plain.section || "General"),
        parent_id: (plain.parentId as string | null) ?? (plain.parent_id as string | null) ?? null,
        name: String(plain.name || "Grup"),
        sort_order: Number(plain.sortOrder ?? plain.sort_order ?? 0),
    };
}

export const GlowNotebookService = {
    list: async (familyCode = "FAM_RAYHAN") => {
        const rows = await GlowNotebookPageModel.findAll({
            where: { familyCode },
            order: [
                ["sortOrder", "ASC"],
                ["modified_on", "DESC"],
            ],
        });
        return rows.map((r) => {
            const plain = r.get({ plain: true }) as Record<string, unknown>;
            return {
                ...plain,
                group_id: (plain.groupId as string | null) ?? null,
            };
        });
    },

    listGroups: async (familyCode = "FAM_RAYHAN"): Promise<NotebookGroupNode[]> => {
        const rows = await GlowNotebookGroupModel.findAll({
            where: { familyCode },
            order: [
                ["sortOrder", "ASC"],
                ["created_on", "ASC"],
            ],
        });
        return rows.map((r) => mapGroup(r.get({ plain: true }) as Record<string, unknown>));
    },

    create: async (
        body: {
            category: string;
            group_id?: string | null;
            title: string;
            content: string;
            sortOrder?: number;
        },
        ctx?: { familyCode?: string; userId?: string | null },
    ) => {
        const familyCode = ctx?.familyCode ?? "FAM_RAYHAN";
        let category = body.category || "General";
        if (body.group_id) {
            const grp = await GlowNotebookGroupModel.findOne({
                where: { id: body.group_id, familyCode },
            });
            if (!grp) throw new NotFoundError("Grup catatan tidak ditemukan.");
            category = String((grp.get({ plain: true }) as Record<string, unknown>).section || category);
        }

        const row = await GlowNotebookPageModel.create({
            category,
            groupId: body.group_id ?? null,
            title: body.title,
            content: body.content,
            sortOrder: body.sortOrder ?? 0,
            familyCode,
            userId: ctx?.userId ?? null,
        });
        const plain = row.get({ plain: true }) as Record<string, unknown>;
        return { ...plain, group_id: (plain.groupId as string | null) ?? null };
    },

    update: async (
        id: string,
        patch: {
            category?: string;
            group_id?: string | null;
            title?: string;
            content?: string;
            sortOrder?: number;
        },
        familyCode = "FAM_RAYHAN",
    ) => {
        const existing = await GlowNotebookPageModel.findByPk(id);
        if (!existing) throw new NotFoundError("Notebook page not found");
        const existingPlain = existing.get({ plain: true }) as Record<string, unknown>;
        if (existingPlain.familyCode && existingPlain.familyCode !== familyCode) {
            throw new ForbiddenError("Akses ditolak.");
        }

        const dbPatch: Record<string, unknown> = {};
        if (patch.title !== undefined) dbPatch.title = patch.title;
        if (patch.content !== undefined) dbPatch.content = patch.content;
        if (patch.sortOrder !== undefined) dbPatch.sortOrder = patch.sortOrder;
        if (patch.category !== undefined) dbPatch.category = patch.category;
        if (patch.group_id !== undefined) {
            if (patch.group_id === null) {
                dbPatch.groupId = null;
            } else {
                const grp = await GlowNotebookGroupModel.findOne({
                    where: { id: patch.group_id, familyCode },
                });
                if (!grp) throw new NotFoundError("Grup tujuan tidak ditemukan.");
                dbPatch.groupId = patch.group_id;
                dbPatch.category = String((grp.get({ plain: true }) as Record<string, unknown>).section);
            }
        }
        return updateRecordById(GlowNotebookPageModel, id, dbPatch, "Notebook page");
    },

    reorder: async (orderedIds: string[], familyCode = "FAM_RAYHAN") => {
        await Promise.all(
            orderedIds.map((id, index) =>
                GlowNotebookPageModel.update(
                    { sortOrder: index },
                    { where: { id, familyCode } },
                ),
            ),
        );
        return { reordered: orderedIds.length };
    },

    remove: async (id: string, familyCode = "FAM_RAYHAN") => {
        const existing = await GlowNotebookPageModel.findByPk(id);
        if (!existing) throw new NotFoundError("Notebook page not found");
        const plain = existing.get({ plain: true }) as Record<string, unknown>;
        if (plain.familyCode && plain.familyCode !== familyCode) {
            throw new ForbiddenError("Akses ditolak.");
        }
        return softDeleteRecordById(GlowNotebookPageModel, id, "Notebook page");
    },

    createGroup: async (
        body: { section: string; parent_id?: string | null; name: string; sort_order?: number },
        ctx?: { familyCode?: string; userId?: string | null },
    ) => {
        const familyCode = ctx?.familyCode ?? "FAM_RAYHAN";
        const allGroups = await GlowNotebookService.listGroups(familyCode);
        const check = validateGroupHierarchy({
            groups: allGroups,
            targetSection: body.section,
            targetParentId: body.parent_id ?? null,
        });
        if (!check.ok) throw new BadRequestError(check.error);

        const row = await GlowNotebookGroupModel.create({
            section: check.resolvedSection,
            parentId: body.parent_id ?? null,
            name: body.name.trim(),
            sortOrder: body.sort_order ?? allGroups.length,
            familyCode,
            userId: ctx?.userId ?? null,
        });
        return mapGroup(row.get({ plain: true }) as Record<string, unknown>);
    },

    updateGroup: async (
        id: string,
        patch: { section?: string; parent_id?: string | null; name?: string; sort_order?: number },
        familyCode = "FAM_RAYHAN",
    ) => {
        const existing = await GlowNotebookGroupModel.findOne({ where: { id, familyCode } });
        if (!existing) throw new NotFoundError("Grup tidak ditemukan.");
        const current = mapGroup(existing.get({ plain: true }) as Record<string, unknown>);

        const nextSection = patch.section ?? current.section;
        const nextParentId = patch.parent_id !== undefined ? patch.parent_id : current.parent_id;

        if (patch.section !== undefined || patch.parent_id !== undefined) {
            const allGroups = await GlowNotebookService.listGroups(familyCode);
            const check = validateGroupHierarchy({
                groups: allGroups,
                movingGroupId: id,
                targetSection: nextSection,
                targetParentId: nextParentId,
            });
            if (!check.ok) throw new BadRequestError(check.error);

            if (check.resolvedSection !== current.section) {
                await GlowNotebookGroupModel.update(
                    { section: check.resolvedSection },
                    { where: { parentId: id, familyCode } },
                );
                await GlowNotebookPageModel.update(
                    { category: check.resolvedSection },
                    { where: { groupId: id, familyCode } },
                );
            }
        }

        const dbPatch: Record<string, unknown> = {};
        if (patch.name !== undefined) dbPatch.name = patch.name.trim();
        if (patch.sort_order !== undefined) dbPatch.sortOrder = patch.sort_order;
        if (patch.section !== undefined || patch.parent_id !== undefined) {
            dbPatch.parentId = nextParentId;
            dbPatch.section = nextParentId
                ? (await GlowNotebookGroupModel.findByPk(nextParentId).then((p) =>
                      p ? String((p.get({ plain: true }) as Record<string, unknown>).section) : nextSection,
                  ))
                : nextSection;
        }
        return updateRecordById(GlowNotebookGroupModel, id, dbPatch, "Notebook group");
    },

    reorderGroups: async (orderedIds: string[], familyCode = "FAM_RAYHAN") => {
        await Promise.all(
            orderedIds.map((id, index) =>
                GlowNotebookGroupModel.update({ sortOrder: index }, { where: { id, familyCode } }),
            ),
        );
        return { reordered: orderedIds.length };
    },

    deleteGroup: async (
        id: string,
        mode: "promote" | "cascade" = "promote",
        familyCode = "FAM_RAYHAN",
    ) => {
        const existing = await GlowNotebookGroupModel.findOne({ where: { id, familyCode } });
        if (!existing) throw new NotFoundError("Grup tidak ditemukan.");
        const current = mapGroup(existing.get({ plain: true }) as Record<string, unknown>);

        const childGroups = await GlowNotebookGroupModel.findAll({
            where: { parentId: id, familyCode },
        });
        const childGroupIds = childGroups.map((c) => String((c.get({ plain: true }) as Record<string, unknown>).id));

        if (mode === "cascade") {
            for (const cid of childGroupIds) {
                const subPages = await GlowNotebookPageModel.findAll({ where: { groupId: cid, familyCode } });
                for (const sp of subPages) {
                    await softDeleteRecordById(
                        GlowNotebookPageModel,
                        String((sp.get({ plain: true }) as Record<string, unknown>).id),
                        "Notebook page",
                    );
                }
                await softDeleteRecordById(GlowNotebookGroupModel, cid, "Notebook group");
            }
            const ownPages = await GlowNotebookPageModel.findAll({ where: { groupId: id, familyCode } });
            for (const p of ownPages) {
                await softDeleteRecordById(
                    GlowNotebookPageModel,
                    String((p.get({ plain: true }) as Record<string, unknown>).id),
                    "Notebook page",
                );
            }
        } else {
            // Default: promote contents 1 level up
            await GlowNotebookGroupModel.update(
                { parentId: current.parent_id },
                { where: { parentId: id, familyCode } },
            );
            await GlowNotebookPageModel.update(
                { groupId: current.parent_id },
                { where: { groupId: id, familyCode } },
            );
        }

        await softDeleteRecordById(GlowNotebookGroupModel, id, "Notebook group");
        return { id, mode, deleted: true };
    },

    deleteSection: async (sectionName: string, familyCode = "FAM_RAYHAN") => {
        const clean = decodeURIComponent(sectionName).trim();
        const groups = await GlowNotebookGroupModel.findAll({
            where: { section: clean, familyCode },
        });
        for (const g of groups) {
            await softDeleteRecordById(
                GlowNotebookGroupModel,
                String((g.get({ plain: true }) as Record<string, unknown>).id),
                "Notebook group",
            );
        }
        const pages = await GlowNotebookPageModel.findAll({
            where: { category: clean, familyCode },
        });
        for (const p of pages) {
            await softDeleteRecordById(
                GlowNotebookPageModel,
                String((p.get({ plain: true }) as Record<string, unknown>).id),
                "Notebook page",
            );
        }
        return { section: clean, deleted_groups: groups.length, deleted_pages: pages.length };
    },
};
