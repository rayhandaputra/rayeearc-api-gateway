import { z } from "zod";

export const ITEM_STATUS_VALUES = [
    "inbox",
    "active",
    "parked",
    "reference",
    "done",
    "archived",
] as const;

export const ITEM_TYPE_VALUES = [
    "note",
    "idea",
    "project",
    "learning",
    "decision",
    "task",
] as const;

export const ItemStatusSchema = z.enum(ITEM_STATUS_VALUES);
export const ItemTypeSchema = z.enum(ITEM_TYPE_VALUES);

export const CreateItemSchema = z.object({
    title: z.string().trim().min(1, "Title is required"),
    content: z.string().nullable().optional(),
    domainId: z.string().uuid().nullable().optional(),
    parentId: z.string().uuid().nullable().optional(),
    type: ItemTypeSchema.optional(),
    status: ItemStatusSchema.optional(),
    nextMicroStep: z.string().nullable().optional(),
    tags: z.array(z.string()).optional(),
    metadata: z.record(z.unknown()).optional(),
});

export const UpdateItemSchema = CreateItemSchema.partial();

export const ListItemsQuerySchema = z.object({
    status: ItemStatusSchema.optional(),
    domainId: z.string().uuid().optional(),
    type: ItemTypeSchema.optional(),
});

export const ItemIdParamSchema = z.object({
    id: z.string().uuid("Invalid item id"),
});

export const ItemContextQuerySchema = z.object({
    maxDepth: z.coerce.number().int().min(1).max(20).default(5),
});

export type CreateItemInput = z.infer<typeof CreateItemSchema>;
export type UpdateItemInput = z.infer<typeof UpdateItemSchema>;
export type ListItemsQuery = z.infer<typeof ListItemsQuerySchema>;
