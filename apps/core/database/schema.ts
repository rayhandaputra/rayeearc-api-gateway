import { sql } from "drizzle-orm";
import {
    type AnyPgColumn,
    index,
    jsonb,
    pgSchema,
    primaryKey,
    text,
    timestamp,
    uuid,
} from "drizzle-orm/pg-core";

export const rayeearcSchema = pgSchema("rayeearc");

export const itemStatusEnum = rayeearcSchema.enum("item_status", [
    "inbox",
    "active",
    "parked",
    "reference",
    "done",
    "archived",
]);

export const itemTypeEnum = rayeearcSchema.enum("item_type", [
    "note",
    "idea",
    "project",
    "learning",
    "decision",
    "task",
]);

export const domains = rayeearcSchema.table("domains", {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    systemPromptHint: text("system_prompt_hint"),
    color: text("color"),
    icon: text("icon"),
    createdAt: timestamp("created_at", { withTimezone: true })
        .defaultNow()
        .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
        .defaultNow()
        .notNull(),
});

export const items = rayeearcSchema.table(
    "items",
    {
        id: uuid("id").defaultRandom().primaryKey(),
        domainId: uuid("domain_id").references(() => domains.id, {
            onDelete: "set null",
        }),
        parentId: uuid("parent_id").references((): AnyPgColumn => items.id, {
            onDelete: "set null",
        }),
        title: text("title").notNull(),
        summary: text("summary"),
        content: text("content"),
        type: itemTypeEnum("type").default("note").notNull(),
        status: itemStatusEnum("status").default("inbox").notNull(),
        nextMicroStep: text("next_micro_step"),
        tags: text("tags")
            .array()
            .default(sql`'{}'::text[]`)
            .notNull(),
        metadata: jsonb("metadata")
            .$type<Record<string, unknown>>()
            .default({})
            .notNull(),
        lastTouchedAt: timestamp("last_touched_at", { withTimezone: true })
            .defaultNow()
            .notNull(),
        createdAt: timestamp("created_at", { withTimezone: true })
            .defaultNow()
            .notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        index("idx_items_metadata_gin").using("gin", table.metadata),
        index("idx_items_domain_id").on(table.domainId),
        index("idx_items_parent_id").on(table.parentId),
        index("idx_items_status").on(table.status),
    ],
);

export const itemLinks = rayeearcSchema.table(
    "item_links",
    {
        sourceId: uuid("source_id")
            .notNull()
            .references(() => items.id, { onDelete: "cascade" }),
        targetId: uuid("target_id")
            .notNull()
            .references(() => items.id, { onDelete: "cascade" }),
        relation: text("relation").notNull(),
        createdAt: timestamp("created_at", { withTimezone: true })
            .defaultNow()
            .notNull(),
    },
    (table) => [
        primaryKey({
            columns: [table.sourceId, table.targetId, table.relation],
        }),
    ],
);

export const itemLogs = rayeearcSchema.table("item_logs", {
    id: uuid("id").defaultRandom().primaryKey(),
    itemId: uuid("item_id")
        .notNull()
        .references(() => items.id, { onDelete: "cascade" }),
    action: text("action").notNull(),
    source: text("source").default("system").notNull(),
    note: text("note"),
    payload: jsonb("payload")
        .$type<Record<string, unknown>>()
        .default({})
        .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
        .defaultNow()
        .notNull(),
});

export type Domain = typeof domains.$inferSelect;
export type NewDomain = typeof domains.$inferInsert;

export type Item = typeof items.$inferSelect;
export type NewItem = typeof items.$inferInsert;

export type ItemLink = typeof itemLinks.$inferSelect;
export type NewItemLink = typeof itemLinks.$inferInsert;

export type ItemLog = typeof itemLogs.$inferSelect;
export type NewItemLog = typeof itemLogs.$inferInsert;

export type ItemStatus = (typeof itemStatusEnum.enumValues)[number];
export type ItemType = (typeof itemTypeEnum.enumValues)[number];
