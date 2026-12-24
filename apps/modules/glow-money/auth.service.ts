import { createHmac, timingSafeEqual } from "crypto";
import { and, asc, eq } from "drizzle-orm";
import { UnauthorizedError } from "../../builder";
import { accountingDb, users } from "../../core/database/accounting-db";

const SESSION_SECRET =
    (typeof Bun !== "undefined" ? Bun.env.AUTH_SECRET : process.env.AUTH_SECRET) ||
    "rayeearc-family-finance-dev-secret";

export interface SessionPayload {
    user_id: string;
    family_code: string;
    name: string;
    member_label: string;
    is_family_admin: boolean;
    exp: number;
}

function signToken(payload: SessionPayload): string {
    const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
    return `${body}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
    if (!token || !token.includes(".")) return null;
    const [body, sig] = token.split(".");
    if (!body || !sig) return null;

    const expected = createHmac("sha256", SESSION_SECRET).update(body).digest("base64url");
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

        const valid = await Bun.password.verify(password, user.passwordHash);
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
};
