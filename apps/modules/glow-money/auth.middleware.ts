import type { MiddlewareHandler } from "hono";
import { fail, HttpStatusCode } from "../../builder";
import { verifySessionToken } from "./auth.service";

const PUBLIC_AUTH_PATHS = new Set([
    "/api/auth/login",
    "/api/auth/logout",
    "/api/auth/me",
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
        return c.json(fail("Unauthorized: login required"), HttpStatusCode.UNAUTHORIZED);
    }

    c.set("session", session);
    await next();
};
