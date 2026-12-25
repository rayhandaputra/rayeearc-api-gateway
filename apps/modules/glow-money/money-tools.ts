import { tool } from "ai";
import { and, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { z } from "zod";
import { accountingCoas, accountingDb } from "../../core/database/accounting-db";
import { categoryService } from "./category.service";
import { dashboardService } from "./dashboard.service";
import { salaryService } from "./salary.service";
import { transactionService } from "./transaction.service";
import { userService } from "./user.service";

const KIND_LABELS = {
    EXPENSE: "Uang Keluar",
    INCOME: "Uang Masuk",
    TRANSFER: "Pindah Uang",
    PAY_BILL: "Bayar Tagihan / Cicilan",
    PAY_ALLOWANCE: "Transfer Jatah / Nafkah",
} as const;

function formatRp(amount: number): string {
    const rounded = Math.round(amount);
    const abs = Math.abs(rounded).toLocaleString("id-ID");
    return rounded < 0 ? `Kurang Rp ${abs}` : `Rp ${abs}`;
}

export const moneyAgentTools = {
    getFinanceDashboard: tool({
        description:
            "Ambil ringkasan kondisi keuangan keluarga atau per anggota (Uang Bebas, uang di rekening, sudah ada jatahnya, tagihan, dan status gaji) dengan teks angka siap pakai.",
        inputSchema: z.object({
            year: z.number().int().optional(),
            month: z.number().int().min(1).max(12).optional(),
            scope: z.enum(["family", "person"]).default("family"),
            user_id: z.string().optional(),
        }),
        execute: async ({ year, month, scope, user_id }) => {
            const dash = await dashboardService.getDashboard(
                year,
                month,
                "month",
                scope,
                user_id,
                "FAM_RAYHAN",
            );
            const cash = dash.summary.total_liquid_assets;
            const safe = dash.summary.safe_to_spend;
            const committed = Math.max(0, cash - safe);
            return {
                siklus: dash.period.cycle_label,
                sudah_isi_saldo_awal: dash.summary.has_opening_balance,
                uang_bebas_teks: formatRp(safe),
                uang_di_rekening_teks: formatRp(cash),
                sudah_ada_jatahnya_teks: formatRp(committed),
                proyeksi_setelah_gajian_teks: formatRp(dash.summary.projected_net_surplus),
                tagihan_belum_dibayar_teks: formatRp(
                    dash.summary.total_bills + dash.summary.total_installments,
                ),
                gaji_status: dash.salary_confirmation?.is_confirmed
                    ? `Gaji sudah masuk (${formatRp(dash.salary_confirmation.confirmed_amount ?? 0)})`
                    : `Gaji belum dikonfirmasi (${formatRp(dash.salary_confirmation?.expected_amount ?? 0)})`,
            };
        },
    }),

    getCategoriesAndBudgets: tool({
        description:
            "Ambil daftar rekening/dompet dan kategori jatah pengeluaran beserta sisa jatahnya.",
        inputSchema: z.object({
            type: z.enum(["EXPENSE", "INCOME", "ASSET"]).optional(),
            year: z.number().int().optional(),
            month: z.number().int().min(1).max(12).optional(),
        }),
        execute: async ({ type, year, month }) => {
            const rows = await categoryService.listCategories({ type, year, month });
            return rows.map((r) => ({
                id: r.id,
                nama: r.name,
                tipe: r.type,
                induk: r.parent_name ?? null,
                batas_bulanan_teks: formatRp(r.effective_budget),
                terpakai_teks: formatRp(r.actual_spent),
                sisa_jatah_teks: formatRp(r.remaining_budget),
            }));
        },
    }),

    getBillsAndInstallments: tool({
        description: "Ambil daftar tagihan dan cicilan yang belum dibayar atau sudah dibayar.",
        inputSchema: z.object({
            status: z.enum(["unpaid", "paid"]).default("unpaid"),
        }),
        execute: async ({ status }) => {
            const res = await transactionService.getBills(status);
            const daftar = res.grouped.flatMap((g) =>
                g.items.map((item) => ({
                    id: item.id,
                    judul: item.title,
                    jumlah_teks: formatRp(item.amount),
                    jatuh_tempo: item.due_date,
                    periode: item.period_key,
                    jenis_pembayaran: item.payment_type,
                })),
            );
            const total = res.grouped.reduce((sum, g) => sum + g.total_amount, 0);
            return {
                status: status === "unpaid" ? "Belum dibayar" : "Sudah dibayar",
                total_teks: formatRp(total),
                jumlah_item: daftar.length,
                daftar,
            };
        },
    }),

    getSalaryProjectionTimeline: tool({
        description: "Ambil jadwal dan status gaji bulanan pada rentang YYYY-MM.",
        inputSchema: z.object({
            from: z.string().regex(/^\d{4}-\d{2}$/),
            to: z.string().regex(/^\d{4}-\d{2}$/),
        }),
        execute: async ({ from, to }) => {
            const res = await salaryService.getTimeline(from, to);
            return res.timeline.map((t) => ({
                periode: t.label,
                nominal_teks: formatRp(t.amount),
                status: t.status_ui,
            }));
        },
    }),

    getFamilyMembersAndResponsibilities: tool({
        description: "Ambil ringkasan dana dan Uang Bebas masing-masing anggota keluarga.",
        inputSchema: z.object({
            year: z.number().int().optional(),
            month: z.number().int().min(1).max(12).optional(),
        }),
        execute: async ({ year, month }) => {
            const res = await userService.listUsersWithResponsibilities("FAM_RAYHAN", year, month);
            return res.members.map((m) => ({
                nama: m.name,
                sebagai: m.member_label,
                dana_dikelola_teks: formatRp(m.responsibilities.total_liquid_assets),
                uang_bebas_teks: formatRp(m.responsibilities.safe_to_spend),
            }));
        },
    }),

    createTransactionDraft: tool({
        description:
            "Buat kartu draf transaksi (Uang Keluar, Uang Masuk, Pindah Uang, Bayar Tagihan/Cicilan, atau Transfer Jatah) untuk dikonfirmasi pengguna. Tidak menulis ke database.",
        inputSchema: z.object({
            kind: z.enum(["EXPENSE", "INCOME", "TRANSFER", "PAY_BILL", "PAY_ALLOWANCE"]),
            amount: z.number().int().positive(),
            discount_amount: z.number().int().min(0).default(0),
            account_coa_id: z.string().min(1),
            target_coa_id: z.string().min(1).optional(),
            bill_or_installment_id: z.string().min(1).optional(),
            payment_type: z.enum(["DEBT_INSTALLMENT", "BILL_PAYMENT", "CC_ROLLOVER"]).optional(),
            period_key: z.string().regex(/^\d{4}-\d{2}$/).optional(),
            planned_transfer_id: z.string().min(1).optional(),
            transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            note: z.string().max(240).optional(),
        }),
        execute: async (input) => {
            if (input.discount_amount > input.amount) {
                return { ok: false, error: "Diskon tidak boleh lebih besar dari nominal." };
            }

            const [account] = await accountingDb
                .select({
                    id: accountingCoas.id,
                    name: accountingCoas.name,
                    type: accountingCoas.type,
                    isActive: accountingCoas.isActive,
                })
                .from(accountingCoas)
                .where(and(eq(accountingCoas.id, input.account_coa_id), eq(accountingCoas.isActive, true)));

            if (!account) {
                return { ok: false, error: "Rekening sumber tidak ditemukan." };
            }

            let targetName: string | null = null;
            if (input.target_coa_id) {
                const [target] = await accountingDb
                    .select({
                        id: accountingCoas.id,
                        name: accountingCoas.name,
                        type: accountingCoas.type,
                        isActive: accountingCoas.isActive,
                    })
                    .from(accountingCoas)
                    .where(and(eq(accountingCoas.id, input.target_coa_id), eq(accountingCoas.isActive, true)));

                if (!target) {
                    return { ok: false, error: "Kategori atau rekening tujuan tidak ditemukan." };
                }
                if (input.kind === "TRANSFER" && target.id === account.id) {
                    return { ok: false, error: "Rekening asal dan tujuan tidak boleh sama." };
                }
                targetName = target.name;
            } else if (input.kind === "EXPENSE" || input.kind === "INCOME" || input.kind === "TRANSFER") {
                return { ok: false, error: "Kategori atau rekening tujuan wajib dipilih." };
            }

            if (input.kind === "PAY_BILL" && (!input.bill_or_installment_id || !input.period_key)) {
                return { ok: false, error: "Tagihan atau cicilan yang dipilih belum lengkap." };
            }

            return {
                ok: true,
                draft: {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT" as const,
                    kind: input.kind,
                    kind_label: KIND_LABELS[input.kind],
                    amount: input.amount,
                    jumlah_teks: formatRp(input.amount),
                    discount_amount: input.discount_amount,
                    account_coa_id: account.id,
                    account_name: account.name,
                    target_coa_id: input.target_coa_id ?? null,
                    category_name: targetName ?? (input.kind === "PAY_BILL" ? "Tagihan / Cicilan" : "-"),
                    bill_or_installment_id: input.bill_or_installment_id ?? null,
                    payment_type: input.payment_type ?? null,
                    period_key: input.period_key ?? input.transaction_date.slice(0, 7),
                    planned_transfer_id: input.planned_transfer_id ?? null,
                    transaction_date: input.transaction_date,
                    note: input.note?.trim() || null,
                },
            };
        },
    }),
};
