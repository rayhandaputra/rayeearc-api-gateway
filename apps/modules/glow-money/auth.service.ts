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
    email?: string;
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
        const cleanEmail = email.trim().toLowerCase();
        const [user] = await accountingDb
            .select()
            .from(users)
            .where(
                and(
                    eq(users.isActive, true),
                    or(eq(users.email, cleanEmail), eq(users.googleEmail, cleanEmail)),
                ),
            );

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
            email: user.googleEmail || user.email,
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
                include_family: user.includeFamily,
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
        const [[dbUser], members] = await Promise.all([
            accountingDb
                .select({ includeFamily: users.includeFamily })
                .from(users)
                .where(eq(users.id, session.user_id)),
            this.listFamilyMembers(session.family_code),
        ]);
        return {
            authenticated: true,
            user: {
                id: session.user_id,
                name: session.name,
                member_label: session.member_label,
                email: session.email ?? null,
                family_code: session.family_code,
                is_family_admin: session.is_family_admin,
                include_family: dbUser?.includeFamily ?? false,
            },
            family_members: members,
        };
    },

    async getUserIncludeFamily(userId?: string | null): Promise<boolean> {
        if (!userId) return false;
        const [row] = await accountingDb
            .select({ includeFamily: users.includeFamily })
            .from(users)
            .where(eq(users.id, userId));
        return Boolean(row?.includeFamily);
    },

    async updatePreferences(userId: string, prefs: { include_family?: boolean }) {
        if (prefs.include_family !== undefined) {
            await accountingDb
                .update(users)
                .set({ includeFamily: Boolean(prefs.include_family), modifiedOn: new Date() })
                .where(eq(users.id, userId));
        }
        return { include_family: await this.getUserIncludeFamily(userId) };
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
            throw new UnauthorizedError("Firebase ID token is required");
        }
        const firebaseApiKey =
            process.env.FIREBASE_WEB_API_KEY || "AIzaSyCsm3LWyvaXjyedSdAHoyQPCbHoecZyPsc";
        const lookupRes = await fetch(
            `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ idToken: idToken.trim() }),
                signal: AbortSignal.timeout(10000),
            },
        );
        const payload = (await lookupRes.json().catch(() => null)) as {
            users?: Array<{
                localId: string;
                email?: string;
                emailVerified?: boolean;
                displayName?: string;
            }>;
            error?: { message?: string };
        } | null;

        const fbUser = payload?.users?.[0];
        if (!lookupRes.ok || payload?.error || !fbUser?.email) {
            throw new UnauthorizedError(payload?.error?.message ?? "Invalid Firebase ID token");
        }

        const email = fbUser.email.trim().toLowerCase();
        if (!fbUser.emailVerified) {
            throw new UnauthorizedError("Unverified Google account");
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

        const sessionPayload: SessionPayload = {
            user_id: user.id,
            family_code: user.familyCode,
            name: user.name,
            member_label: user.memberLabel,
            email: user.googleEmail || user.email,
            is_family_admin: user.isFamilyAdmin,
            exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
        };
        const token = signToken(sessionPayload);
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
                include_family: user.includeFamily,
            },
            family_members: members,
        };
    },

    async changePassword(userId: string, oldPassword: string, newPassword: string) {
        if (!newPassword || newPassword.length < 4) {
            throw new UnauthorizedError("Password baru minimal 4 karakter.");
        }
        const [user] = await accountingDb
            .select()
            .from(users)
            .where(and(eq(users.id, userId), eq(users.isActive, true)));
        if (!user) {
            throw new UnauthorizedError("Akun tidak ditemukan.");
        }
        const valid = await verifyPassword(oldPassword, user.passwordHash);
        if (!valid) {
            throw new UnauthorizedError("Password lama tidak cocok.");
        }
        const newHash = await hashPassword(newPassword);
        await accountingDb
            .update(users)
            .set({ passwordHash: newHash, modifiedOn: new Date() })
            .where(eq(users.id, userId));
        return { changed: true };
    },
};
