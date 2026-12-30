import { and, asc, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { BadRequestError, NotFoundError } from "../../builder";
import { accountingDb, moneyCustomReminders } from "../../core/database/accounting-db";

export const customReminderService = {
    async list(familyCode = "FAM_RAYHAN") {
        const rows = await accountingDb
            .select()
            .from(moneyCustomReminders)
            .where(eq(moneyCustomReminders.familyCode, familyCode))
            .orderBy(asc(moneyCustomReminders.remindAt));

        return rows.map((r) => ({
            id: r.id,
            title: r.title,
            remind_at: r.remindAt,
            enable_alarm: r.enableAlarm,
            enable_push: r.enablePush,
            is_done: r.isDone,
            created_on: r.createdOn,
        }));
    },

    async create(params: {
        familyCode: string;
        userId: string;
        title: string;
        remindAt: string;
        enableAlarm?: boolean;
        enablePush?: boolean;
    }) {
        if (!params.title?.trim()) throw new BadRequestError("Judul pengingat wajib diisi.");
        const dt = new Date(params.remindAt);
        if (Number.isNaN(dt.getTime())) throw new BadRequestError("Tanggal & jam tidak valid.");
        const id = `rmd_${ulid()}`;
        await accountingDb.insert(moneyCustomReminders).values({
            id,
            familyCode: params.familyCode,
            userId: params.userId,
            title: params.title.trim(),
            remindAt: dt,
            enableAlarm: params.enableAlarm ?? true,
            enablePush: params.enablePush ?? true,
            isDone: false,
        });
        return { id, remind_at: dt.toISOString() };
    },

    async update(
        id: string,
        familyCode: string,
        patch: { is_done?: boolean; title?: string; remind_at?: string; enable_alarm?: boolean },
    ) {
        const [existing] = await accountingDb
            .select()
            .from(moneyCustomReminders)
            .where(
                and(
                    eq(moneyCustomReminders.id, id),
                    eq(moneyCustomReminders.familyCode, familyCode),
                ),
            );
        if (!existing) throw new NotFoundError("Pengingat tidak ditemukan.");

        await accountingDb
            .update(moneyCustomReminders)
            .set({
                ...(patch.is_done !== undefined ? { isDone: patch.is_done } : {}),
                ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
                ...(patch.remind_at !== undefined ? { remindAt: new Date(patch.remind_at) } : {}),
                ...(patch.enable_alarm !== undefined ? { enableAlarm: patch.enable_alarm } : {}),
            })
            .where(eq(moneyCustomReminders.id, id));
        return { id, updated: true };
    },

    async remove(id: string, familyCode: string) {
        await accountingDb
            .delete(moneyCustomReminders)
            .where(
                and(
                    eq(moneyCustomReminders.id, id),
                    eq(moneyCustomReminders.familyCode, familyCode),
                ),
            );
        return { id, deleted: true };
    },
};
