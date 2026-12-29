import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { and, asc, eq, or } from "drizzle-orm";
import { argon2id, argon2Verify } from "hash-wasm";
import { UnauthorizedError } from "../../builder";
import { accountingDb, users } from "../../core/database/accounting-db";

export async function hashPassword(password: string): Promise<string> {
    if (typeof Bun !== "undefined" && Bun.password) {
        return Bun.password.hash(password);
    }
    return argon2id({
        password,
        salt: randomBytes(16),
        parallelism: 1,
        iterations: 2,
        memorySize: 65536,
        hashLength: 32,
        outputType: "encoded",
    });
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
    if (typeof Bun !== "undefined" && Bun.password) {
        return Bun.password.verify(password, hash);
    }
    return argon2Verify({ password, hash });
}

const EPHEMERAL_FALLBACK = randomBytes(32).toString("hex");

function getSessionSecret(): string {
    const authSecret =
        (typeof Bun !== "undefined" ? Bun.env.AUTH_SECRET : process.env.AUTH_SECRET)?.trim() ?? "";
    if (authSecret.length >= 16) {
        return authSecret;
    }
    const dbUrl =
        (typeof Bun !== "undefined" ? Bun.env.DATABASE_URL : process.env.DATABASE_URL)?.trim() ?? "";
    if (dbUrl.length > 0) {
        return createHmac("sha256", "rayeearc-session-key-v1").update(dbUrl).digest("hex");
    }
    return EPHEMERAL_FALLBACK;
}

export interface SessionPayload {
    user_id: string;
    family_code: string;
    name: string;
    member_label: string;
    is_family_admin: boolean;
    scope?: "full" | "tv_readonly";
    sid?: string;
    exp: number;
}

function signToken(payload: SessionPayload): string {
    const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = createHmac("sha256", getSessionSecret()).update(body).digest("base64url");
    return `${body}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
    if (!token || !token.includes(".")) return null;
    const [body, sig] = token.split(".");
    if (!body || !sig) return null;

    const expected = createHmac("sha256", getSessionSecret()).update(body).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
        return null;
    }

    try {
        const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
        if (parsed.exp < Date.now()) return null;
        return parsed;
    } catch {
        return null;
    }
}

export const authService = {
    async login(email: string, password: string) {
        const [user] = await accountingDb
            .select()
            .from(users)
            .where(and(eq(users.email, email.trim().toLowerCase()), eq(users.isActive, true)));

        if (!user) {
            throw new UnauthorizedError("Invalid email or password");
        }

        const valid = await verifyPassword(password, user.passwordHash);
        if (!valid) {
            throw new UnauthorizedError("Invalid email or password");
        }

        const payload: SessionPayload = {
            user_id: user.id,
            family_code: user.familyCode,
            name: user.name,
            member_label: user.memberLabel,
            is_family_admin: user.isFamilyAdmin,
            exp: Date.now() + 1000 * 60 * 60 * 24 * 30, // 30 days
        };

        const token = signToken(payload);
        const members = await this.listFamilyMembers(user.familyCode);

        return {
            token,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                member_label: user.memberLabel,
                family_code: user.familyCode,
                is_family_admin: user.isFamilyAdmin,
            },
            family_members: members,
        };
    },

    async listFamilyMembers(familyCode: string) {
        const rows = await accountingDb
            .select({
                id: users.id,
                name: users.name,
                member_label: users.memberLabel,
                is_family_admin: users.isFamilyAdmin,
            })
            .from(users)
            .where(and(eq(users.familyCode, familyCode), eq(users.isActive, true)))
            .orderBy(asc(users.createdOn));

        return rows;
    },

    async me(token?: string | null) {
        const session = verifySessionToken(token);
        if (!session) {
            return { authenticated: false, user: null, family_members: [] };
        }
        const members = await this.listFamilyMembers(session.family_code);
        return {
            authenticated: true,
            user: {
                id: session.user_id,
                name: session.name,
                member_label: session.member_label,
                family_code: session.family_code,
                is_family_admin: session.is_family_admin,
            },
            family_members: members,
        };
    },

    issueTvSessionToken(familyCode: string, approvedByUserId: string, sid?: string): string {
        const payload: SessionPayload = {
            user_id: approvedByUserId,
            family_code: familyCode,
            name: "TV Keluarga",
            member_label: "TV",
            is_family_admin: false,
            scope: "tv_readonly",
            ...(sid ? { sid } : {}),
            exp: Date.now() + 1000 * 60 * 60 * 24 * 90, // 90 days
        };
        return signToken(payload);
    },

    async loginWithFirebaseGoogle(idToken: string) {
        if (!idToken?.trim()) {
            throw new UnauthorizedError("Google ID token is required");
        }
        const tokenRes = await fetch(
            `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken.trim())}`,
        );
        if (!tokenRes.ok) {
            throw new UnauthorizedError("Invalid Google token");
        }
        const info = (await tokenRes.json().catch(() => null)) as {
            email?: string;
            email_verified?: string | boolean;
            aud?: string;
            azp?: string;
        } | null;

        const email = info?.email?.trim().toLowerCase();
        const verified = info?.email_verified === true || info?.email_verified === "true";
        if (!email || !verified) {
            throw new UnauthorizedError("Unverified Google account");
        }

        const expectedAud = process.env.GOOGLE_CLIENT_ID || process.env.FIREBASE_GOOGLE_CLIENT_ID;
        if (expectedAud && info?.aud !== expectedAud && info?.azp !== expectedAud) {
            throw new UnauthorizedError("Google token audience mismatch");
        }

        const [user] = await accountingDb
            .select()
            .from(users)
            .where(
                and(
                    eq(users.isActive, true),
                    or(eq(users.googleEmail, email), eq(users.email, email)),
                ),
            );

        if (!user) {
            throw new UnauthorizedError(`Email Google (${email}) belum terdaftar di keluarga ini`);
        }

        const payload: SessionPayload = {
            user_id: user.id,
            family_code: user.familyCode,
            name: user.name,
            member_label: user.memberLabel,
            is_family_admin: user.isFamilyAdmin,
            exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
        };
        const token = signToken(payload);
        const members = await this.listFamilyMembers(user.familyCode);

        return {
            token,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                member_label: user.memberLabel,
                family_code: user.familyCode,
                is_family_admin: user.isFamilyAdmin,
            },
            family_members: members,
        };
    },
};
