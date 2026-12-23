import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { NotFoundError } from "../../builder";
import { db, items, type Item } from "../../core";
import type {
    CreateItemInput,
    ListItemsQuery,
    UpdateItemInput,
} from "./constant";

export interface ItemContextNode extends Item {
    depth: number;
}

export const ItemsService = {
    list: async (filters: ListItemsQuery = {}): Promise<Item[]> => {
        const conditions: SQL[] = [];

        if (filters.status) {
            conditions.push(eq(items.status, filters.status));
        }
        if (filters.domainId) {
            conditions.push(eq(items.domainId, filters.domainId));
        }
        if (filters.type) {
            conditions.push(eq(items.type, filters.type));
        }

        return db
            .select()
            .from(items)
            .where(conditions.length > 0 ? and(...conditions) : undefined)
            .orderBy(desc(items.createdAt));
    },

    create: async (data: CreateItemInput): Promise<Item> => {
        const [created] = await db
            .insert(items)
            .values({
                title: data.title,
                content: data.content ?? null,
                domainId: data.domainId ?? null,
                parentId: data.parentId ?? null,
                type: data.type ?? "note",
                status: data.status ?? "inbox",
                nextMicroStep: data.nextMicroStep ?? null,
                tags: data.tags ?? [],
                metadata: data.metadata ?? {},
            })
            .returning();

        return created;
    },

    findOrFail: async (id: string): Promise<Item> => {
        const [item] = await db
            .select()
            .from(items)
            .where(eq(items.id, id))
            .limit(1);

        if (!item) {
            throw new NotFoundError(`Item ${id} not found`);
        }

        return item;
    },

    update: async (id: string, data: UpdateItemInput): Promise<Item> => {
        await ItemsService.findOrFail(id);

        const [updated] = await db
            .update(items)
            .set({
                ...data,
                updatedAt: new Date(),
            })
            .where(eq(items.id, id))
            .returning();

        if (!updated) {
            throw new NotFoundError(`Item ${id} not found`);
        }

        return updated;
    },

    remove: async (id: string): Promise<{ id: string; deleted: boolean }> => {
        await ItemsService.findOrFail(id);
        await db.delete(items).where(eq(items.parentId, id));
        await db.delete(items).where(eq(items.id, id));
        return { id, deleted: true };
    },

    getContextTree: async (
        itemId: string,
        maxDepth = 5,
    ): Promise<ItemContextNode[]> => {
        const result = await db.execute(sql`
            WITH RECURSIVE context_chain AS (
                SELECT
                    id,
                    domain_id AS "domainId",
                    parent_id AS "parentId",
                    title,
                    content,
                    type,
                    status,
                    next_micro_step AS "nextMicroStep",
                    tags,
                    metadata,
                    created_at AS "createdAt",
                    updated_at AS "updatedAt",
                    0 AS depth
                FROM rayeearc.items
                WHERE id = ${itemId}::uuid

                UNION ALL

                SELECT
                    p.id,
                    p.domain_id AS "domainId",
                    p.parent_id AS "parentId",
                    p.title,
                    p.content,
                    p.type,
                    p.status,
                    p.next_micro_step AS "nextMicroStep",
                    p.tags,
                    p.metadata,
                    p.created_at AS "createdAt",
                    p.updated_at AS "updatedAt",
                    c.depth + 1 AS depth
                FROM rayeearc.items p
                INNER JOIN context_chain c ON c."parentId" = p.id
                WHERE c.depth < ${maxDepth}
            )
            SELECT * FROM context_chain
            ORDER BY depth DESC
        `);

        const rows = result.rows as unknown as ItemContextNode[];
        if (rows.length === 0) {
            throw new NotFoundError(`Item ${itemId} not found`);
        }

        return rows;
    },
};
