import { z } from "zod";

export const GLOW_NOTEBOOK_PREFIX = "/glow/notebook";

export const CreateNotebookPageSchema = z.object({
    category: z.string().trim().min(1).max(64).default("General"),
    title: z.string().min(1).max(255).default("Untitled"),
    content: z.string().default(""),
    sortOrder: z.number().int().min(0).optional(),
});

export const UpdateNotebookPageSchema = z.object({
    category: z.string().trim().min(1).max(64).optional(),
    title: z.string().min(1).max(255).optional(),
    content: z.string().optional(),
    sortOrder: z.number().int().min(0).optional(),
});

export const ReorderNotebookPagesSchema = z.object({
    orderedIds: z.array(z.string().min(1).max(26)).min(1),
});

export const IdParamSchema = z.object({
    id: z.string().min(1).max(26),
});
