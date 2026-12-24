import { createHash, timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";

function getConfiguredTokens(): string[] {
    const raw =
        (typeof Bun !== "undefined" ? Bun.env.MCP_READONLY_TOKENS : process.env.MCP_READONLY_TOKENS) ??
        (typeof Bun !== "undefined" ? Bun.env.MCP_READONLY_TOKEN : process.env.MCP_READONLY_TOKEN) ??
        "";
    return raw
        .split(",")
        .map((t) => t.trim())
        .filter((t) => t.length >= 16);
}

function sha256(value: string): Buffer {
    return createHash("sha256").update(value, "utf8").digest();
}

export function getTokenFingerprint(c: Parameters<MiddlewareHandler>[0]): string {
    const auth = c.req.header("authorization") ?? "";
    const apiKey = c.req.header("x-api-key") ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : apiKey.trim();
    if (!token) return "anon";
    return createHash("sha256").update(token, "utf8").digest("hex").slice(0, 12);
}

export const mcpAuthMiddleware: MiddlewareHandler = async (c, next) => {
    // Reject tokens passed via URL query string so credentials never leak into URLs or logs
    if (c.req.query("token") !== undefined || c.req.query("api_key") !== undefined) {
        return c.json({ error: "Token must be sent in Authorization or X-API-Key header, never in URL." }, 401);
    }

    const configured = getConfiguredTokens();
    if (configured.length === 0) {
        return c.json({ error: "MCP read-only auth is not configured." }, 401);
    }

    const authHeader = c.req.header("authorization") ?? "";
    const xApiKey = c.req.header("x-api-key") ?? "";
    const presented = authHeader.toLowerCase().startsWith("bearer ")
        ? authHeader.slice(7).trim()
        : xApiKey.trim();

    if (!presented) {
        return c.json({ error: "Unauthorized" }, 401);
    }

    const presentedDigest = sha256(presented);
    const matched = configured.some((tok) => timingSafeEqual(presentedDigest, sha256(tok)));
    if (!matched) {
        return c.json({ error: "Unauthorized" }, 401);
    }

    await next();
};
