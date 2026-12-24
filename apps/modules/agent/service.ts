import { createOpenAI } from "@ai-sdk/openai";
import { stepCountIs, streamText, tool } from "ai";
import { and, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import {
    AI_CONFIG,
    db,
    domains,
    itemLogs,
    items,
    itemTypeEnum,
} from "../../core";
import type { AgentChatInput } from "./constant";
import { moneyAgentTools } from "../glow-money/money-tools";

const BASE_SYSTEM_PROMPT = [
    "You are RayeeArc, a focused personal knowledge, family finance & execution assistant.",
    "Use the available tools to inspect active items, check inbox/parked items, inspect child sub-items via `getItemChildren`, traverse parent context trees, park new ideas without derailing current focus, and log progress.",
    "You also have full access to Family Finance tools (`getFinanceDashboard`, `getCategoriesAndBudgets`, `getBillsAndInstallments`, `getSalaryProjectionTimeline`, `getFamilyMembersAndResponsibilities`, `recordExpense`, `recordIncome`, `createOrUpdateCategory`, `assignCategoryHolder`, `createBillOrInstallment`, `payBillOrInstallment`, `transferBetweenWallets`, `transferInternalAllowance`) to audit, answer questions, or tidy up financial records.",
    "When the user asks about learning or work progress (e.g. 'sudah belajar apa saja?', 'udah sampai mana?'), check `metadata` (including `progressPercent`, `progressLogs`, `contentExcerpt`), `content`, `nextMicroStep`, and call `getItemChildren` for section items so you can report exact progress percentages, completed sub-pages, and recent notes.",
    "When the user asks about work progress or status and `getActiveItems` returns empty—or when the user asks for a summary of ideas—automatically call `getInboxAndParked` so you can give a complete picture across `active`, `inbox`, and `parked` items.",
    "Respond in clean, concise Markdown (use bullet lists and moderate bold formatting for readability), grounded strictly in the retrieved database records.",
].join(" ");

const openai = createOpenAI({
    apiKey: AI_CONFIG.apiKey,
    baseURL: AI_CONFIG.baseURL,
});

async function resolveDomainId(slug?: string): Promise<string | null | undefined> {
    if (!slug) return undefined;
    const [domain] = await db
        .select({ id: domains.id })
        .from(domains)
        .where(eq(domains.slug, slug))
        .limit(1);
    return domain?.id ?? null;
}

export const AgentService = {
    chat: async ({ messages, domainSlug }: AgentChatInput): Promise<Response> => {
        let systemPrompt = BASE_SYSTEM_PROMPT;

        if (domainSlug) {
            const [domain] = await db
                .select({
                    name: domains.name,
                    systemPromptHint: domains.systemPromptHint,
                })
                .from(domains)
                .where(eq(domains.slug, domainSlug))
                .limit(1);

            if (domain?.systemPromptHint) {
                systemPrompt = `${BASE_SYSTEM_PROMPT}\n\nDomain (${domain.name}) context:\n${domain.systemPromptHint}`;
            }
        }

        const result = streamText({
            model: openai(AI_CONFIG.model),
            system: systemPrompt,
            messages,
            stopWhen: stepCountIs(5),
            tools: {
                ...moneyAgentTools,
                getActiveItems: tool({
                    description:
                        "Fetch active items from rayeearc.items, optionally filtered by domainSlug or item type.",
                    inputSchema: z.object({
                        domainSlug: z.string().trim().min(1).optional(),
                        type: z.enum(itemTypeEnum.enumValues).optional(),
                    }),
                    execute: async ({ domainSlug: filterSlug, type }) => {
                        const conditions: SQL[] = [eq(items.status, "active")];

                        if (type) {
                            conditions.push(eq(items.type, type));
                        }

                        const domainId = await resolveDomainId(filterSlug);
                        if (domainId === null) return [];
                        if (domainId) {
                            conditions.push(eq(items.domainId, domainId));
                        }

                        return db
                            .select({
                                id: items.id,
                                title: items.title,
                                type: items.type,
                                summary: items.summary,
                                content: items.content,
                                nextMicroStep: items.nextMicroStep,
                                metadata: items.metadata,
                                lastTouchedAt: items.lastTouchedAt,
                            })
                            .from(items)
                            .where(and(...conditions))
                            .orderBy(desc(items.lastTouchedAt));
                    },
                }),

                getItemChildren: tool({
                    description:
                        "Fetch direct child items for a parent item (e.g., pages inside a tracked Notebook section) from rayeearc.items.",
                    inputSchema: z.object({
                        parentId: z.string().uuid(),
                    }),
                    execute: async ({ parentId }) => {
                        return db
                            .select({
                                id: items.id,
                                title: items.title,
                                type: items.type,
                                status: items.status,
                                content: items.content,
                                nextMicroStep: items.nextMicroStep,
                                metadata: items.metadata,
                                lastTouchedAt: items.lastTouchedAt,
                            })
                            .from(items)
                            .where(eq(items.parentId, parentId))
                            .orderBy(desc(items.lastTouchedAt));
                    },
                }),

                getInboxAndParked: tool({
                    description:
                        "Fetch items with status 'inbox' or 'parked' from rayeearc.items, optionally filtered by status, domainSlug, or item type.",
                    inputSchema: z.object({
                        status: z.enum(["inbox", "parked"]).optional(),
                        domainSlug: z.string().trim().min(1).optional(),
                        type: z.enum(itemTypeEnum.enumValues).optional(),
                    }),
                    execute: async ({
                        status: filterStatus,
                        domainSlug: filterSlug,
                        type,
                    }) => {
                        const conditions: SQL[] = [
                            filterStatus
                                ? eq(items.status, filterStatus)
                                : inArray(items.status, ["inbox", "parked"]),
                        ];

                        if (type) {
                            conditions.push(eq(items.type, type));
                        }

                        const domainId = await resolveDomainId(filterSlug);
                        if (domainId === null) return [];
                        if (domainId) {
                            conditions.push(eq(items.domainId, domainId));
                        }

                        return db
                            .select({
                                id: items.id,
                                title: items.title,
                                type: items.type,
                                status: items.status,
                                summary: items.summary,
                                nextMicroStep: items.nextMicroStep,
                                lastTouchedAt: items.lastTouchedAt,
                            })
                            .from(items)
                            .where(and(...conditions))
                            .orderBy(desc(items.lastTouchedAt));
                    },
                }),

                getItemContextTree: tool({
                    description:
                        "Retrieve an item and its recursive parent chain from rayeearc.items using a WITH RECURSIVE CTE.",
                    inputSchema: z.object({
                        itemId: z.string().uuid(),
                        maxDepth: z.number().int().min(1).max(20).optional(),
                    }),
                    execute: async ({ itemId, maxDepth = 5 }) => {
                        const queryResult = await db.execute(sql`
                            WITH RECURSIVE context_chain AS (
                                SELECT
                                    id,
                                    domain_id AS "domainId",
                                    parent_id AS "parentId",
                                    title,
                                    summary,
                                    content,
                                    type,
                                    status,
                                    next_micro_step AS "nextMicroStep",
                                    last_touched_at AS "lastTouchedAt",
                                    0 AS depth
                                FROM rayeearc.items
                                WHERE id = ${itemId}::uuid

                                UNION ALL

                                SELECT
                                    p.id,
                                    p.domain_id AS "domainId",
                                    p.parent_id AS "parentId",
                                    p.title,
                                    p.summary,
                                    p.content,
                                    p.type,
                                    p.status,
                                    p.next_micro_step AS "nextMicroStep",
                                    p.last_touched_at AS "lastTouchedAt",
                                    c.depth + 1 AS depth
                                FROM rayeearc.items p
                                INNER JOIN context_chain c ON c."parentId" = p.id
                                WHERE c.depth < ${maxDepth}
                            )
                            SELECT * FROM context_chain
                            ORDER BY depth DESC
                        `);

                        return queryResult.rows;
                    },
                }),

                parkNewIdea: tool({
                    description:
                        "Save a new idea into rayeearc.items with status 'parked' and type 'idea'.",
                    inputSchema: z.object({
                        title: z.string().trim().min(1),
                        content: z.string().optional(),
                        summary: z.string().optional(),
                        domainId: z.string().uuid().optional(),
                        parentId: z.string().uuid().optional(),
                        tags: z.array(z.string()).optional(),
                    }),
                    execute: async (input) => {
                        const [created] = await db
                            .insert(items)
                            .values({
                                title: input.title,
                                content: input.content ?? null,
                                summary: input.summary ?? null,
                                domainId: input.domainId ?? null,
                                parentId: input.parentId ?? null,
                                tags: input.tags ?? [],
                                status: "parked",
                                type: "idea",
                            })
                            .returning({
                                id: items.id,
                                title: items.title,
                                status: items.status,
                                type: items.type,
                                createdAt: items.createdAt,
                            });

                        return created;
                    },
                }),

                logProgress: tool({
                    description:
                        "Append a progress log to rayeearc.item_logs (source: 'ai_agent') and update lastTouchedAt (and optionally nextMicroStep) on rayeearc.items.",
                    inputSchema: z.object({
                        itemId: z.string().uuid(),
                        note: z.string().trim().min(1),
                        nextMicroStep: z.string().trim().optional(),
                    }),
                    execute: async ({ itemId, note, nextMicroStep }) => {
                        const now = new Date();

                        const [updatedItem] = await db
                            .update(items)
                            .set({
                                lastTouchedAt: now,
                                updatedAt: now,
                                ...(nextMicroStep !== undefined
                                    ? { nextMicroStep }
                                    : {}),
                            })
                            .where(eq(items.id, itemId))
                            .returning({
                                id: items.id,
                                title: items.title,
                                nextMicroStep: items.nextMicroStep,
                                lastTouchedAt: items.lastTouchedAt,
                            });

                        if (!updatedItem) {
                            return { ok: false, error: `Item ${itemId} not found` };
                        }

                        const [logEntry] = await db
                            .insert(itemLogs)
                            .values({
                                itemId,
                                action: "progress_logged",
                                source: "ai_agent",
                                note,
                                payload: nextMicroStep
                                    ? { nextMicroStep }
                                    : {},
                            })
                            .returning({
                                id: itemLogs.id,
                                itemId: itemLogs.itemId,
                                source: itemLogs.source,
                                note: itemLogs.note,
                                createdAt: itemLogs.createdAt,
                            });

                        return {
                            ok: true,
                            item: updatedItem,
                            log: logEntry,
                        };
                    },
                }),
            },
        });

        return result.toUIMessageStreamResponse();
    },
};
