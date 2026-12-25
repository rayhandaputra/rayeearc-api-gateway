import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from "../../builder";
import { accountingDb, accountingTvQrSessions } from "../../core/database/accounting-db";
import { authService, type SessionPayload } from "./auth.service";

const QR_TTL_MS = 3 * 60 * 1000; // 3 minutes

function sha256Hex(value: string): string {
    return createHash("sha256").update(value, "utf8").digest("hex");
}

function getWebBaseUrl(): string | null {
    const raw =
        (typeof Bun !== "undefined"
            ? Bun.env.WEB_URL || Bun.env.FRONTEND_URL
            : process.env.WEB_URL || process.env.FRONTEND_URL) ?? "";
    const trimmed = raw.trim().replace(/\/+$/, "");
    return trimmed.length > 0 ? trimmed : null;
}

export const tvQrService = {
    async startQrSession() {
        const qrId = `tvqr_${ulid()}`;
        const deviceSecret = randomBytes(24).toString("hex");
        const expiresAt = new Date(Date.now() + QR_TTL_MS);

        await accountingDb.insert(accountingTvQrSessions).values({
            id: qrId,
            secretHash: sha256Hex(deviceSecret),
            status: "PENDING",
            expiresAt,
        });

        return {
            qr_id: qrId,
            device_secret: deviceSecret,
            expires_at: expiresAt.toISOString(),
            pair_path: `/glow/tv-pair?code=${qrId}`,
            web_base_url: getWebBaseUrl(),
        };
    },

    async approveQrSession(qrId: string, session: SessionPayload) {
        if (session.scope === "tv_readonly") {
            throw new ForbiddenError("Sesi TV tidak dapat menyetujui perangkat lain");
        }

        const [updated] = await accountingDb
            .update(accountingTvQrSessions)
            .set({
                status: "APPROVED",
                familyCode: session.family_code,
                approvedByUserId: session.user_id,
                approvedOn: new Date(),
            })
            .where(
                and(
                    eq(accountingTvQrSessions.id, qrId),
                    eq(accountingTvQrSessions.status, "PENDING"),
                    gt(accountingTvQrSessions.expiresAt, sql`NOW()`),
                ),
            )
            .returning();

        if (!updated) {
            const [existing] = await accountingDb
                .select({
                    status: accountingTvQrSessions.status,
                    expiresAt: accountingTvQrSessions.expiresAt,
                })
                .from(accountingTvQrSessions)
                .where(eq(accountingTvQrSessions.id, qrId));

            if (!existing) {
                throw new NotFoundError("Kode QR tidak ditemukan");
            }
            if (existing.expiresAt <= new Date()) {
                throw new BadRequestError("Kode QR sudah kedaluwarsa, silakan buat ulang di TV");
            }
            throw new ConflictError("Kode QR sudah digunakan");
        }

        return {
            qr_id: qrId,
            status: "APPROVED" as const,
            family_code: session.family_code,
        };
    },

    async checkQrStatus(qrId: string, deviceSecret: string) {
        const [row] = await accountingDb
            .select()
            .from(accountingTvQrSessions)
            .where(eq(accountingTvQrSessions.id, qrId));

        if (!row) {
            throw new NotFoundError("Sesi QR tidak ditemukan");
        }

        const presented = Buffer.from(sha256Hex(deviceSecret), "utf8");
        const stored = Buffer.from(row.secretHash, "utf8");
        if (presented.length !== stored.length || !timingSafeEqual(presented, stored)) {
            throw new UnauthorizedError("Secret perangkat TV tidak valid");
        }

        if (row.status === "CONSUMED") {
            return { status: "CONSUMED" as const, token: null, family_code: null };
        }

        if (row.expiresAt <= new Date()) {
            return { status: "EXPIRED" as const, token: null, family_code: null };
        }

        if (row.status === "PENDING") {
            return {
                status: "PENDING" as const,
                expires_at: row.expiresAt.toISOString(),
                token: null,
                family_code: null,
            };
        }

        // Atomic single-use claim: APPROVED -> CONSUMED
        const [consumed] = await accountingDb
            .update(accountingTvQrSessions)
            .set({ status: "CONSUMED", consumedOn: new Date() })
            .where(
                and(
                    eq(accountingTvQrSessions.id, qrId),
                    eq(accountingTvQrSessions.status, "APPROVED"),
                ),
            )
            .returning();

        if (!consumed || !consumed.familyCode || !consumed.approvedByUserId) {
            return { status: "CONSUMED" as const, token: null, family_code: null };
        }

        const token = authService.issueTvSessionToken(
            consumed.familyCode,
            consumed.approvedByUserId,
        );

        return {
            status: "APPROVED" as const,
            token,
            family_code: consumed.familyCode,
        };
    },
};
