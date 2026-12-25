import { and, asc, desc, eq, gt, lt, sql } from "drizzle-orm";
import { ulid } from "ulid";
import {
    accountingDb,
    accountingTvEvents,
    type TvEventType,
} from "../../core/database/accounting-db";

const DEFAULT_TTL_SECONDS = 60;

export const tvEventService = {
    async emit(params: {
        familyCode: string;
        eventType: TvEventType;
        payload?: Record<string, unknown>;
        createdByUserId?: string | null;
        ttlSeconds?: number;
    }) {
        const id = `tve_${ulid()}`;
        const ttl = params.ttlSeconds ?? DEFAULT_TTL_SECONDS;
        const expiresAt = new Date(Date.now() + ttl * 1000);

        await accountingDb.insert(accountingTvEvents).values({
            id,
            familyCode: params.familyCode,
            eventType: params.eventType,
            payload: params.payload ?? {},
            createdByUserId: params.createdByUserId ?? null,
            expiresAt,
        });

        // Opportunistic cleanup of old expired rows (>10 minutes ago)
        await accountingDb
            .delete(accountingTvEvents)
            .where(lt(accountingTvEvents.expiresAt, sql`NOW() - INTERVAL '10 minutes'`));

        return { id, event_type: params.eventType };
    },

    async emitSafe(params: {
        familyCode: string;
        eventType: TvEventType;
        payload?: Record<string, unknown>;
        createdByUserId?: string | null;
        ttlSeconds?: number;
    }) {
        try {
            return await this.emit(params);
        } catch (err) {
            console.error("[tv-event] emitSafe failed:", err);
            return null;
        }
    },

    async pollEvents(familyCode: string, afterId?: string | null) {
        const cleanAfter = afterId?.trim() || "";
        if (!cleanAfter) {
            const [latest] = await accountingDb
                .select({ id: accountingTvEvents.id })
                .from(accountingTvEvents)
                .where(
                    and(
                        eq(accountingTvEvents.familyCode, familyCode),
                        gt(accountingTvEvents.expiresAt, sql`NOW()`),
                    ),
                )
                .orderBy(desc(accountingTvEvents.id))
                .limit(1);

            return {
                latest_id: latest?.id ?? "",
                events: [],
            };
        }

        const rows = await accountingDb
            .select({
                id: accountingTvEvents.id,
                event_type: accountingTvEvents.eventType,
                payload: accountingTvEvents.payload,
                created_on: accountingTvEvents.createdOn,
            })
            .from(accountingTvEvents)
            .where(
                and(
                    eq(accountingTvEvents.familyCode, familyCode),
                    gt(accountingTvEvents.id, cleanAfter),
                    gt(accountingTvEvents.expiresAt, sql`NOW()`),
                ),
            )
            .orderBy(asc(accountingTvEvents.id))
            .limit(20);

        const latestId = rows.length > 0 ? rows[rows.length - 1].id : cleanAfter;
        return {
            latest_id: latestId,
            events: rows.map((r) => ({
                id: r.id,
                event_type: r.event_type,
                payload: r.payload,
                created_on: r.created_on.toISOString(),
            })),
        };
    },
};
