import type { MiddlewareHandler } from "hono";
import { getTokenFingerprint } from "./auth.middleware";

interface Bucket {
    count: number;
    resetAt: number;
}

const buckets = new Map<string, Bucket>();

function getLimitConfig() {
    const maxRaw =
        (typeof Bun !== "undefined" ? Bun.env.MCP_RATE_LIMIT_MAX : process.env.MCP_RATE_LIMIT_MAX) ?? "60";
    const winRaw =
        (typeof Bun !== "undefined" ? Bun.env.MCP_RATE_LIMIT_WINDOW_MS : process.env.MCP_RATE_LIMIT_WINDOW_MS) ??
        "60000";
    return {
        max: Math.max(1, Number(maxRaw) || 60),
        windowMs: Math.max(1000, Number(winRaw) || 60000),
    };
}

export const mcpRateLimitMiddleware: MiddlewareHandler = async (c, next) => {
    const { max, windowMs } = getLimitConfig();
    const now = Date.now();
    const ip =
        c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
        c.req.header("x-real-ip") ||
        "unknown";
    const key = `${getTokenFingerprint(c)}:${ip}`;

    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
        bucket = { count: 0, resetAt: now + windowMs };
        buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > max) {
        const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
        c.header("Retry-After", String(retryAfterSec));
        return c.json({ error: "Too Many Requests", retry_after_seconds: retryAfterSec }, 429);
    }

    await next();
};
