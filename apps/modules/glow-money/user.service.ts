import { and, asc, eq, inArray } from "drizzle-orm";
import { ulid } from "ulid";
import { ConflictError, NotFoundError } from "../../builder";
import { accountingCoas, accountingDb, users } from "../../core/database/accounting-db";
import { dashboardService } from "./dashboard.service";
import { resolveActivePaydayCycle } from "./formula.service";

export const userService = {
    async listUsersWithResponsibilities(
        familyCode = "FAM_RAYHAN",
        year?: number,
        month?: number,
    ) {
        const activeCycle = resolveActivePaydayCycle();
        const targetYear = year ?? activeCycle.year;
        const targetMonth = month ?? activeCycle.month;

        const [memberRows, allCoas] = await Promise.all([
            accountingDb
                .select()
                .from(users)
                .where(and(eq(users.familyCode, familyCode), eq(users.isActive, true)))
                .orderBy(asc(users.createdOn)),
            accountingDb
                .select()
                .from(accountingCoas)
                .where(and(eq(accountingCoas.familyCode, familyCode), eq(accountingCoas.isActive, true)))
                .orderBy(asc(accountingCoas.sortOrder), asc(accountingCoas.code)),
        ]);

        const members = await Promise.all(
            memberRows.map(async (u) => {
                const dash = await dashboardService.getDashboard(
                    targetYear,
                    targetMonth,
                    "month",
                    "person",
                    u.id,
                    familyCode,
                );
                const assignedCoas = allCoas
                    .filter((c) => c.fundHolderUserId === u.id)
                    .map((c) => ({
                        id: c.id,
                        code: c.code,
                        name: c.name,
                        type: c.type,
                        monthly_budget: c.monthlyBudget,
                        is_family_budget: c.isFamilyBudget,
                    }));

                return {
                    id: u.id,
                    email: u.email,
                    name: u.name,
                    member_label: u.memberLabel,
                    family_code: u.familyCode,
                    is_family_admin: u.isFamilyAdmin,
                    tv_pin: u.tvPin,
                    responsibilities: {
                        total_liquid_assets: dash.summary.total_liquid_assets,
                        total_expense_budget: dash.summary.total_expense_budget,
                        total_savings_target: dash.summary.total_savings_target,
                        total_bills_and_installments:
                            dash.summary.total_bills + dash.summary.total_installments,
                        total_spending: dash.summary.total_spending,
                        internal_allowance_in: dash.summary.internal_allowance_in,
                        internal_allowance_out: dash.summary.internal_allowance_out,
                        safe_to_spend: dash.summary.safe_to_spend,
                    },
                    assigned_coas: assignedCoas,
                };
            }),
        );

        return {
            family_code: familyCode,
            period: { year: targetYear, month: targetMonth },
            members,
            available_coas: allCoas.map((c) => ({
                id: c.id,
                code: c.code,
                name: c.name,
                type: c.type,
                monthly_budget: c.monthlyBudget,
                fund_holder_user_id: c.fundHolderUserId,
                is_family_budget: c.isFamilyBudget,
            })),
        };
    },

    async createUser(input: {
        email: string;
        password: string;
        name: string;
        member_label: string;
        family_code: string;
        is_family_admin: boolean;
        tv_pin?: string | null;
    }) {
        const normalizedEmail = input.email.trim().toLowerCase();
        const [existing] = await accountingDb
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, normalizedEmail));

        if (existing) {
            throw new ConflictError("Email sudah terdaftar");
        }

        const passwordHash = await Bun.password.hash(input.password);
        const id = `usr_${ulid()}`;

        const [created] = await accountingDb
            .insert(users)
            .values({
                id,
                email: normalizedEmail,
                passwordHash,
                name: input.name.trim(),
                memberLabel: input.member_label.trim(),
                familyCode: input.family_code.trim(),
                isFamilyAdmin: input.is_family_admin,
                tvPin: input.tv_pin?.trim() || null,
                isActive: true,
            })
            .returning({
                id: users.id,
                email: users.email,
                name: users.name,
                member_label: users.memberLabel,
                family_code: users.familyCode,
                is_family_admin: users.isFamilyAdmin,
            });

        return created;
    },

    async updateUser(
        id: string,
        patch: {
            name?: string;
            member_label?: string;
            email?: string;
            password?: string;
            is_family_admin?: boolean;
            tv_pin?: string | null;
            is_active?: boolean;
        },
    ) {
        const [target] = await accountingDb.select().from(users).where(eq(users.id, id));
        if (!target) {
            throw new NotFoundError("User not found");
        }

        const passwordHash = patch.password
            ? await Bun.password.hash(patch.password)
            : undefined;

        const [updated] = await accountingDb
            .update(users)
            .set({
                ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
                ...(patch.member_label !== undefined
                    ? { memberLabel: patch.member_label.trim() }
                    : {}),
                ...(patch.email !== undefined ? { email: patch.email.trim().toLowerCase() } : {}),
                ...(passwordHash ? { passwordHash } : {}),
                ...(patch.is_family_admin !== undefined
                    ? { isFamilyAdmin: patch.is_family_admin }
                    : {}),
                ...(patch.tv_pin !== undefined ? { tvPin: patch.tv_pin?.trim() || null } : {}),
                ...(patch.is_active !== undefined ? { isActive: patch.is_active } : {}),
                modifiedOn: new Date(),
            })
            .where(eq(users.id, id))
            .returning({
                id: users.id,
                email: users.email,
                name: users.name,
                member_label: users.memberLabel,
                family_code: users.familyCode,
                is_family_admin: users.isFamilyAdmin,
            });

        return updated;
    },

    async deleteUser(id: string) {
        const [target] = await accountingDb.select().from(users).where(eq(users.id, id));
        if (!target) {
            throw new NotFoundError("User not found");
        }

        await accountingDb.transaction(async (tx) => {
            await tx
                .update(accountingCoas)
                .set({ fundHolderUserId: null, modifiedOn: new Date() })
                .where(eq(accountingCoas.fundHolderUserId, id));

            await tx
                .update(users)
                .set({ isActive: false, modifiedOn: new Date() })
                .where(eq(users.id, id));
        });

        return { id, is_active: false };
    },

    async assignCoasToUser(userId: string, coaIds: string[]) {
        const [target] = await accountingDb.select().from(users).where(eq(users.id, userId));
        if (!target || !target.isActive) {
            throw new NotFoundError("User not found");
        }

        await accountingDb.transaction(async (tx) => {
            // Unassign COAs previously held by this user
            await tx
                .update(accountingCoas)
                .set({ fundHolderUserId: null, modifiedOn: new Date() })
                .where(eq(accountingCoas.fundHolderUserId, userId));

            if (coaIds.length > 0) {
                await tx
                    .update(accountingCoas)
                    .set({ fundHolderUserId: userId, modifiedOn: new Date() })
                    .where(
                        and(
                            eq(accountingCoas.familyCode, target.familyCode),
                            inArray(accountingCoas.id, coaIds),
                        ),
                    );
            }
        });

        return { user_id: userId, assigned_coa_ids: coaIds };
    },
};
