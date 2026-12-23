import { softDeleteRecordById, updateRecordById } from "../../shared";
import { GlowNotebookPageModel } from "./model";

export const GlowNotebookService = {
    list: async () => {
        const rows = await GlowNotebookPageModel.findAll({
            order: [
                ["sortOrder", "ASC"],
                ["modified_on", "DESC"],
            ],
        });
        return rows.map((r) => r.get({ plain: true }));
    },

    create: async (body: {
        category: string;
        title: string;
        content: string;
        sortOrder?: number;
    }) => {
        const row = await GlowNotebookPageModel.create({
            category: body.category || "General",
            title: body.title,
            content: body.content,
            sortOrder: body.sortOrder ?? 0,
        });
        return row.get({ plain: true });
    },

    update: (id: string, patch: Record<string, unknown>) =>
        updateRecordById(GlowNotebookPageModel, id, patch, "Notebook page"),

    reorder: async (orderedIds: string[]) => {
        await Promise.all(
            orderedIds.map((id, index) =>
                GlowNotebookPageModel.update(
                    { sortOrder: index },
                    { where: { id } },
                ),
            ),
        );
        return { reordered: orderedIds.length };
    },

    remove: (id: string) => softDeleteRecordById(GlowNotebookPageModel, id, "Notebook page"),
};
