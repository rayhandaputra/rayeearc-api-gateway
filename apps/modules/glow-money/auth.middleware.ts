import type { MiddlewareHandler } from "hono";
import { fail, HttpStatusCode } from "../../builder";
import { verifySessionToken } from "./auth.service";

const PUBLIC_AUTH_PATHS = new Set([
    "/api/auth/login",
    "/api/auth/logout",
    "/api/auth/me",
]);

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
