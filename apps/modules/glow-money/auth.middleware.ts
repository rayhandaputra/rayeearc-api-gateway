import type { Context, MiddlewareHandler } from "hono";
import { fail, HttpStatusCode } from "../../builder";
import { type SessionPayload, verifySessionToken } from "./auth.service";
import { tvQrService } from "./tv-qr.service";

const LOCAL_DEV_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function getEnv(key: string): string | undefined {
    return typeof Bun !== "undefined" ? Bun.env[key] : process.env[key];
}

function extractHostname(hostHeader?: string | null): string {
    if (!hostHeader) return "";
    const trimmed = hostHeader.trim().toLowerCase();
    if (trimmed.startsWith("[")) {
        const endBracket = trimmed.indexOf("]");
        return endBracket > 0 ? trimmed.slice(0, endBracket + 1) : "";
    }
    return trimmed.split(":")[0] ?? "";
}

export function isDevNoAuthAllowed(c: Context): boolean {
    if (getEnv("DEV_NO_AUTH") !== "true") return false;
    if (getEnv("NODE_ENV") === "production") return false;
    if (getEnv("VERCEL") || getEnv("VERCEL_ENV") || getEnv("VERCEL_URL")) return false;

    const dbUrl = getEnv("DATABASE_URL");
    if (!dbUrl) return false;
    try {
        const dbName = new URL(dbUrl).pathname.replace(/^\/+/, "");
        if (dbName !== "rayeearc_restore_test") return false;
    } catch {
        return false;
    }

    const reqHostname = (() => {
        try {
            return new URL(c.req.url).hostname.toLowerCase();
        } catch {
            return "";
        }
    })();
    const hostHeader = extractHostname(c.req.header("host"));
    const fwdHost = extractHostname(c.req.header("x-forwarded-host"));

    if (!LOCAL_DEV_HOSTS.has(reqHostname)) return false;
    if (hostHeader && !LOCAL_DEV_HOSTS.has(hostHeader)) return false;
    if (fwdHost && !LOCAL_DEV_HOSTS.has(fwdHost)) return false;

    return true;
}

export const DEV_DEFAULT_SESSION: SessionPayload = {
    user_id: "usr_husband",
    family_code: "FAM_RAYHAN",
    name: "Rayhan",
    member_label: "Suami",
    is_family_admin: true,
    exp: Number.MAX_SAFE_INTEGER,
};

const PUBLIC_AUTH_PATHS = new Set([
    "/api/auth/login",
    "/api/auth/logout",
    "/api/auth/me",
    "/api/tv/auth/qr/start",
    "/api/tv/auth/qr/status",
]);

const TV_READONLY_ALLOWED_PATHS = new Set([
    "/api/tv/family-health",
    "/api/tv/events",
    "/api/auth/logout",
]);

interface LoginBucket {
    count: number;
    resetAt: number;
}

const loginBuckets = new Map<string, LoginBucket>();
const LOGIN_MAX_ATTEMPTS = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export const loginRateLimitMiddleware: MiddlewareHandler = async (c, next) => {
    const now = Date.now();
    const ip =
        c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
        c.req.header("x-real-ip") ||
        "unknown";

    let bucket = loginBuckets.get(ip);
    if (!bucket || now >= bucket.resetAt) {
        bucket = { count: 0, resetAt: now + LOGIN_WINDOW_MS };
        loginBuckets.set(ip, bucket);
    }

    bucket.count += 1;
    if (bucket.count > LOGIN_MAX_ATTEMPTS) {
        const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
        c.header("Retry-After", String(retryAfterSec));
        return c.json(
            fail(`Terlalu banyak percobaan login. Coba lagi dalam ${retryAfterSec} detik.`),
            HttpStatusCode.TOO_MANY_REQUESTS,
        );
    }

    await next();
};

export const requireAuthSession: MiddlewareHandler = async (c, next) => {
    if (PUBLIC_AUTH_PATHS.has(c.req.path)) {
        await next();
        return;
    }

    const cookie = c.req.header("cookie") ?? "";
    const match = cookie.match(/(?:^|;\s*)rayeearc_session=([^;]+)/);
    const token = match?.[1] ? decodeURIComponent(match[1]) : null;
    const session = verifySessionToken(token);

    if (!session) {
        if (isDevNoAuthAllowed(c)) {
            c.set("session", DEV_DEFAULT_SESSION);
            await next();
            return;
        }
        return c.json(fail("Unauthorized: login required"), HttpStatusCode.UNAUTHORIZED);
    }

    if (session.scope === "tv_readonly") {
        if (!TV_READONLY_ALLOWED_PATHS.has(c.req.path)) {
            return c.json(fail("Forbidden: TV session is read-only for TV dashboard"), HttpStatusCode.FORBIDDEN);
        }
        if (session.sid) {
            const active = await tvQrService.isSessionActive(session.sid);
            if (!active) {
                return c.json(fail("Unauthorized: TV device session has been revoked"), HttpStatusCode.UNAUTHORIZED);
            }
        }
    }

    c.set("session", session);
    await next();
};
