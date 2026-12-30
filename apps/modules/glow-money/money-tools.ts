import { tool } from "ai";
import { and, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { z } from "zod";
import { accountingCoas, accountingDb, users } from "../../core/database/accounting-db";
import { categoryService } from "./category.service";
import { creditCardService } from "./credit-card.service";
import { dashboardService } from "./dashboard.service";
import { featureNoteService } from "./feature-note.service";
import { resolveActivePaydayCycle } from "./formula.service";
import { resolvePaydayCycleKeyFromDate } from "./ledger.helper";
import { incomeService } from "./income.service";
import { moneyDraftService } from "./money-draft.service";
import { salaryService } from "./salary.service";
import { transactionService } from "./transaction.service";
import { tvEventService } from "./tv-event.service";
import { userService } from "./user.service";

const KIND_LABELS = {
    EXPENSE: "Uang Keluar",
    INCOME: "Uang Masuk",
    TRANSFER: "Pindah Uang",
    PAY_BILL: "Bayar Tagihan / Cicilan",
    PAY_ALLOWANCE: "Transfer Jatah / Nafkah",
    CREATE_ARREARS: "Catat Dana Nunggak",
    CREATE_BILL: "Catat Tagihan / Hutang",
    CREATE_INSTALLMENT: "Tambah Cicilan Multi-Bulan",
    UPDATE_BILL: "Ubah Tagihan / Cicilan",
    DELETE_BILL: "Hapus Tagihan / Cicilan",
    CREATE_CATEGORY: "Tambah Kategori Anggaran",
    UPDATE_CATEGORY: "Ubah Kategori Anggaran",
    DELETE_CATEGORY: "Hapus Kategori Anggaran",
    SET_BUDGET_SCHEDULE: "Atur Jadwal Anggaran",
    BORROW_SAVINGS: "Pinjam dari Tabungan",
    CC_ROLLOVER: "Rollover Kartu Kredit",
    UPSERT_SALARY_SCHEDULE: "Atur Jadwal Gaji",
} as const;

async function resolveHolderByName(holderName: string | undefined, familyCode: string) {
    if (!holderName) return { ok: true as const, userId: undefined as string | null | undefined, label: "" };
    const q = holderName.trim().toLowerCase();
    if (q === "keluarga" || q === "bersama" || q === "none" || q === "null") {
        return { ok: true as const, userId: null, label: "Keluarga" };
    }
    const members = await accountingDb
        .select({ id: users.id, name: users.name, label: users.memberLabel })
        .from(users)
        .where(and(eq(users.familyCode, familyCode), eq(users.isActive, true)));
    const match = members.find(
        (m) => m.name.toLowerCase().includes(q) || m.label.toLowerCase().includes(q),
    );
    if (!match) {
        return {
            ok: false as const,
            error: `Pengelola "${holderName}" tidak ditemukan. Pilihan: Keluarga, ${members.map((m) => `${m.name} (${m.label})`).join(", ")}.`,
        };
    }
    return { ok: true as const, userId: match.id, label: `${match.name} (${match.label})` };
}

function formatRp(amount: number): string {
    const rounded = Math.round(amount);
    const abs = Math.abs(rounded).toLocaleString("id-ID");
    return rounded < 0 ? `Kurang Rp ${abs}` : `Rp ${abs}`;
}

type CoaMatchRow = {
    id: string;
    name: string;
    type: string;
    parentId: string | null;
};

async function matchCoaByNameOrId(
    nameQuery?: string,
    idFallback?: string,
    allowedTypes?: string[],
): Promise<
    | { ok: true; coa: CoaMatchRow }
    | { ok: false; error: string; choices?: string[] }
> {
    const rows = await accountingDb
        .select({
            id: accountingCoas.id,
            name: accountingCoas.name,
            type: accountingCoas.type,
            parentId: accountingCoas.parentId,
        })
        .from(accountingCoas)
        .where(
            and(
                eq(accountingCoas.familyCode, "FAM_RAYHAN"),
                eq(accountingCoas.isActive, true),
            ),
        );

    const pool = allowedTypes
        ? rows.filter((r) => allowedTypes.includes(r.type))
        : rows;

    if (idFallback) {
        const byId = pool.find((r) => r.id === idFallback);
        if (byId) return { ok: true, coa: byId };
    }

    const q = (nameQuery ?? "").trim().toLowerCase();
    if (!q) {
        return {
            ok: false,
            error: "Nama rekening atau kategori belum disebutkan.",
            choices: pool.slice(0, 8).map((r) => r.name),
        };
    }

    // Alias ramah orang awam untuk pemasukan luar gaji (promo/hemat & bansos pemerintah)
    if (allowedTypes?.includes("INCOME")) {
        if (/promo|diskon|hemat|cashback|voucher/.test(q)) {
            const promoCoa = pool.find((r) => r.id === "coa_04");
            if (promoCoa) return { ok: true, coa: promoCoa };
        }
        if (/bansos|pemerintah|subsidi|bantuan|bonus|hadiah|thr|lainnya/.test(q)) {
            const otherCoa = pool.find((r) => r.id === "coa_03");
            if (otherCoa) return { ok: true, coa: otherCoa };
        }
    }

    // Alias ramah orang awam untuk kategori belanja & dompet anggota
    if (allowedTypes?.includes("EXPENSE")) {
        if (/jajan\s*(ean|rayhan|suami)|uang\s*jajan/.test(q)) {
            const jajanCoa = pool.find((r) => r.id === "01MAHAR9284053DM9DPWNR4S16");
            if (jajanCoa) return { ok: true, coa: jajanCoa };
        }
    }
    if (allowedTypes?.includes("ASSET")) {
        if (/uang\s*istri|dompet\s*istri|kas\s*istri/.test(q)) {
            const wifeCoa = pool.find((r) => r.id === "coa_20");
            if (wifeCoa) return { ok: true, coa: wifeCoa };
        }
        if (/kantong\s*suami|dompet\s*suami|wallet\s*suami|rekening\s*suami/.test(q)) {
            const pocketSuami =
                pool.find(
                    (r) =>
                        r.name.toLowerCase().includes("suami") &&
                        !r.name.toLowerCase().includes("payroll"),
                ) ?? pool.find((r) => r.id === "coa_01");
            if (pocketSuami) return { ok: true, coa: pocketSuami };
        }
        if (/uang\s*suami|bank\s*suami|payroll/.test(q)) {
            const husbCoa = pool.find((r) => r.id === "coa_01");
            if (husbCoa) return { ok: true, coa: husbCoa };
        }
    }

    const exact = pool.filter((r) => r.name.toLowerCase() === q);
    if (exact.length === 1) return { ok: true, coa: exact[0]! };

    const partial = pool.filter((r) => r.name.toLowerCase().includes(q));
    if (partial.length === 1) return { ok: true, coa: partial[0]! };
    if (partial.length > 1) {
        return {
            ok: false,
            error: `Ada ${partial.length} pilihan yang cocok: ${partial.map((r) => r.name).join(", ")}. Mana yang dimaksud?`,
            choices: partial.map((r) => r.name),
        };
    }

    const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
    const tokenMatches =
        tokens.length > 0
            ? pool.filter((r) => tokens.every((t) => r.name.toLowerCase().includes(t)))
            : [];
    if (tokenMatches.length === 1) return { ok: true, coa: tokenMatches[0]! };
    if (tokenMatches.length > 1) {
        return {
            ok: false,
            error: `Ada ${tokenMatches.length} pilihan yang cocok: ${tokenMatches.map((r) => r.name).join(", ")}. Mana yang dimaksud?`,
            choices: tokenMatches.map((r) => r.name),
        };
    }

    return {
        ok: false,
        error: `Tidak ditemukan pilihan bernama "${nameQuery}". Pilihan yang tersedia: ${pool.slice(0, 8).map((r) => r.name).join(", ")}.`,
        choices: pool.slice(0, 8).map((r) => r.name),
    };
}

export function createMoneyAgentTools(ctx?: { family_code?: string; user_id?: string }) {
    const familyCode = ctx?.family_code ?? "FAM_RAYHAN";
    const userId = ctx?.user_id ?? "usr_husband";
    return {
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
        description:
            "Ambil daftar tagihan dan cicilan. Default hanya siklus aktif agar sama dengan layar. Set include_all_periods=true HANYA jika pengguna meminta semua bulan.",
        inputSchema: z.object({
            status: z.enum(["unpaid", "paid"]).default("unpaid"),
            include_all_periods: z.boolean().default(false),
            year: z.number().int().optional(),
            month: z.number().int().min(1).max(12).optional(),
        }),
        execute: async ({ status, include_all_periods, year, month }) => {
            if (!include_all_periods) {
                const dash = await dashboardService.getDashboard(
                    year,
                    month,
                    "month",
                    "family",
                    undefined,
                    "FAM_RAYHAN",
                );
                const items = dash.active_bills_and_installments.filter((item) =>
                    status === "unpaid" ? !item.is_paid : item.is_paid,
                );
                const total = items.reduce((sum, item) => sum + item.amount, 0);
                return {
                    cakupan: `Siklus aktif (${dash.period.cycle_label})`,
                    status: status === "unpaid" ? "Belum dibayar" : "Sudah dibayar",
                    total_teks: formatRp(total),
                    jumlah_item: items.length,
                    daftar: items.map((item) => ({
                        judul: item.title,
                        jumlah_teks: formatRp(item.amount),
                        jatuh_tempo: item.due_date,
                        periode: item.period_key,
                    })),
                };
            }

            const res = await transactionService.getBills(status);
            const daftar = res.grouped.flatMap((g) =>
                g.items.map((item) => ({
                    judul: item.title,
                    jumlah_teks: formatRp(item.amount),
                    jatuh_tempo: item.due_date,
                    periode: item.period_key,
                })),
            );
            const total = res.grouped.reduce((sum, g) => sum + g.total_amount, 0);
            return {
                cakupan: "Semua bulan",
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
            "WAJIB langsung dipanggil saat pengguna menyebut nominal, rekening, dan kebutuhan/kategori (mis. 'beli bensin 50rb pakai Bank Payroll' -> account_name='Bank Payroll', category_name='bensin'). JANGAN bertanya kategori jika pengguna sudah menyebut kata kebutuhannya; server yang mencocokkan nama. Tidak menulis ke database.",
        inputSchema: z.object({
            kind: z.enum(["EXPENSE", "INCOME", "TRANSFER", "PAY_BILL", "PAY_ALLOWANCE"]),
            amount: z.number().int().positive(),
            discount_amount: z.number().int().min(0).default(0),
            account_name: z.string().min(1).optional(),
            account_coa_id: z.string().min(1).optional(),
            category_name: z.string().min(1).optional(),
            target_coa_id: z.string().min(1).optional(),
            bill_name: z.string().min(1).optional(),
            bill_or_installment_id: z.string().min(1).optional(),
            payment_type: z.enum(["DEBT_INSTALLMENT", "BILL_PAYMENT", "CC_ROLLOVER"]).optional(),
            period_key: z.string().regex(/^\d{4}-\d{2}$/).optional(),
            planned_transfer_id: z.string().min(1).optional(),
            transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            note: z.string().max(240).optional(),
            gali_lobang_category_name: z.string().min(1).optional(),
            gali_lobang_target_period: z.string().regex(/^\d{4}-\d{2}$/).optional(),
        }),
        execute: async (input) => {
            if (input.discount_amount > input.amount) {
                return { ok: false, error: "Diskon tidak boleh lebih besar dari nominal." };
            }

            const accountMatch = await matchCoaByNameOrId(
                input.account_name,
                input.account_coa_id,
                ["ASSET", "LIABILITY"],
            );
            if (!accountMatch.ok) {
                return accountMatch;
            }
            const account = accountMatch.coa;

            let targetCoa: CoaMatchRow | null = null;
            if (input.kind === "EXPENSE" || input.kind === "INCOME" || input.kind === "TRANSFER") {
                const targetTypes =
                    input.kind === "EXPENSE"
                        ? ["EXPENSE"]
                        : input.kind === "INCOME"
                          ? ["INCOME"]
                          : ["ASSET"];
                const targetMatch = await matchCoaByNameOrId(
                    input.category_name,
                    input.target_coa_id,
                    targetTypes,
                );
                if (!targetMatch.ok) {
                    return targetMatch;
                }
                targetCoa = targetMatch.coa;
                if (input.kind === "TRANSFER" && targetCoa.id === account.id) {
                    return { ok: false, error: "Rekening asal dan tujuan tidak boleh sama." };
                }
            }

            let resolvedBillId = input.bill_or_installment_id ?? null;
            let resolvedPaymentType = input.payment_type ?? null;
            let resolvedPeriodKey =
                input.period_key ??
                (input.kind === "EXPENSE"
                    ? resolvePaydayCycleKeyFromDate(input.transaction_date)
                    : input.transaction_date.slice(0, 7));
            let resolvedLabel = targetCoa?.name ?? "-";
            let remainingAfterPay: number | null = null;
            let enrichedNote = input.note?.trim() || "";

            if (input.kind === "EXPENSE" && targetCoa) {
                const [coaRow] = await accountingDb
                    .select({ budgetSchedule: accountingCoas.budgetSchedule })
                    .from(accountingCoas)
                    .where(eq(accountingCoas.id, targetCoa.id));
                const perOcc = coaRow?.budgetSchedule?.per_occurrence_amount ?? 0;
                if (perOcc > 0 && input.amount < perOcc) {
                    const saved = perOcc - input.amount;
                    const savingNote = `Hemat ${formatRp(saved)} dari jatah ${formatRp(perOcc)} per pengisian`;
                    enrichedNote = enrichedNote ? `${enrichedNote} · ${savingNote}` : savingNote;
                }
            }

            if (input.kind === "PAY_BILL") {
                const dash = await dashboardService.getDashboard(
                    undefined,
                    undefined,
                    "month",
                    "family",
                    undefined,
                    familyCode,
                );
                const unpaid = dash.active_bills_and_installments.filter((b) => !b.is_paid);
                if (!resolvedBillId && input.bill_name) {
                    const bq = input.bill_name.trim().toLowerCase();
                    const matches = unpaid.filter((b) => b.title.toLowerCase().includes(bq));
                    if (matches.length === 0) {
                        return {
                            ok: false,
                            error: `Tagihan "${input.bill_name}" tidak ditemukan di siklus aktif. Pilihan: ${unpaid.map((u) => u.title).join(", ") || "tidak ada"}.`,
                        };
                    }
                    if (matches.length > 1) {
                        return {
                            ok: false,
                            error: `Ada beberapa tagihan yang cocok: ${matches.map((m) => m.title).join(", ")}. Mana yang dimaksud?`,
                            choices: matches.map((m) => m.title),
                        };
                    }
                    resolvedBillId = matches[0]!.id;
                    resolvedPaymentType = matches[0]!.payment_type as
                        | "DEBT_INSTALLMENT"
                        | "BILL_PAYMENT"
                        | "CC_ROLLOVER";
                    resolvedPeriodKey = matches[0]!.period_key;
                    resolvedLabel = matches[0]!.title;
                    if (input.amount < matches[0]!.amount) {
                        remainingAfterPay = matches[0]!.amount - input.amount;
                        const partNote = `Bayar sebagian · Sisa tagihan menjadi ${formatRp(remainingAfterPay)}`;
                        enrichedNote = enrichedNote ? `${enrichedNote} · ${partNote}` : partNote;
                    }
                } else if (!resolvedBillId) {
                    return {
                        ok: false,
                        error: `Sebutkan nama tagihan yang ingin dibayar. Pilihan di siklus aktif: ${unpaid.map((u) => u.title).join(", ") || "tidak ada"}.`,
                    };
                }
            }

            let galiLobangCoaId: string | null = null;
            let galiLobangPeriodKey: string | null = null;
            if (input.kind === "PAY_BILL" && input.gali_lobang_category_name) {
                const gMatch = await matchCoaByNameOrId(
                    input.gali_lobang_category_name,
                    undefined,
                    ["EXPENSE"],
                );
                if (!gMatch.ok) return gMatch;
                galiLobangCoaId = gMatch.coa.id;
                galiLobangPeriodKey = input.gali_lobang_target_period ?? resolvedPeriodKey;
                const glNote = `Gali Lobang potong jatah ${gMatch.coa.name} (${galiLobangPeriodKey})`;
                enrichedNote = enrichedNote ? `${enrichedNote} · ${glNote}` : glNote;
            }

            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT" as const,
                    kind: input.kind,
                    kind_label: KIND_LABELS[input.kind],
                    amount: input.amount,
                    jumlah_teks: formatRp(input.amount),
                    discount_amount: input.discount_amount,
                    account_coa_id: account.id,
                    account_name: account.name,
                    target_coa_id: targetCoa?.id ?? null,
                    category_name: resolvedLabel,
                    bill_or_installment_id: resolvedBillId,
                    payment_type: resolvedPaymentType,
                    period_key: resolvedPeriodKey,
                    planned_transfer_id: input.planned_transfer_id ?? null,
                    transaction_date: input.transaction_date,
                    note: enrichedNote || null,
                    remaining_after_pay: remainingAfterPay,
                    gali_lobang_coa_id: galiLobangCoaId,
                    gali_lobang_period_key: galiLobangPeriodKey,
                },
                familyCode,
                userId,
            );

            return {
                ok: true,
                draft: savedDraft,
            };
        },
    }),

    createArrearsDraft: tool({
        description:
            "Buat draf Dana Nunggak (kewajiban dadakan di luar kas, tanpa langsung memotong saldo bank). Gunakan saat pengguna menyebut 'catat tunggakan' / 'nunggak', termasuk jika menyebut sementara pinjam dari anggaran tertentu (mis. budget bensin).",
        inputSchema: z.object({
            title: z.string().min(1).max(200),
            amount: z.number().int().positive(),
            category_name: z.string().optional(),
            gali_lobang_category_name: z.string().optional(),
            period_key: z.string().regex(/^\d{4}-\d{2}$/).optional(),
            transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            note: z.string().max(240).optional(),
        }),
        execute: async (input) => {
            let expenseCoaId: string | null = null;
            if (input.category_name) {
                const m = await matchCoaByNameOrId(input.category_name, undefined, ["EXPENSE"]);
                if (m.ok) expenseCoaId = m.coa.id;
            }
            const resolvedPeriod = input.period_key ?? resolvePaydayCycleKeyFromDate(input.transaction_date);
            let galiCoaId: string | null = null;
            let galiLabel = "";
            if (input.gali_lobang_category_name) {
                const g = await matchCoaByNameOrId(input.gali_lobang_category_name, undefined, ["EXPENSE"]);
                if (!g.ok) return g;
                galiCoaId = g.coa.id;
                galiLabel = `Potong dari budget ${g.coa.name} (${resolvedPeriod})`;
            }
            const combinedNote = [galiLabel, input.note?.trim()].filter(Boolean).join(" · ");
            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT",
                    kind: "CREATE_ARREARS",
                    kind_label: KIND_LABELS.CREATE_ARREARS,
                    amount: input.amount,
                    jumlah_teks: formatRp(input.amount),
                    discount_amount: 0,
                    account_coa_id: "",
                    account_name: "Belum dibayar (Nunggak)",
                    target_coa_id: expenseCoaId,
                    category_name: input.title,
                    bill_title: input.title,
                    bill_or_installment_id: null,
                    payment_type: null,
                    period_key: resolvedPeriod,
                    planned_transfer_id: null,
                    transaction_date: input.transaction_date,
                    due_date: input.transaction_date,
                    gali_lobang_coa_id: galiCoaId,
                    gali_lobang_period_key: galiCoaId ? resolvedPeriod : null,
                    note: combinedNote || null,
                },
                familyCode,
                userId,
            );
            return { ok: true, draft: savedDraft };
        },
    }),

    createBillDraft: tool({
        description:
            "Buat draf tagihan atau hutang baru (mis. SPayLater 1 bulan, OVO PayLater). Tidak menulis ke database sebelum pengguna menekan Simpan.",
        inputSchema: z.object({
            title: z.string().min(1).max(200),
            amount: z.number().int().positive(),
            due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
            category_name: z.string().optional(),
            note: z.string().max(240).optional(),
        }),
        execute: async (input) => {
            const dueDate = input.due_date ?? resolveActivePaydayCycle().end_date;
            let expenseCoaId: string | null = null;
            if (input.category_name) {
                const m = await matchCoaByNameOrId(input.category_name, undefined, ["EXPENSE"]);
                if (m.ok) expenseCoaId = m.coa.id;
            }
            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT",
                    kind: "CREATE_BILL",
                    kind_label: KIND_LABELS.CREATE_BILL,
                    amount: input.amount,
                    jumlah_teks: formatRp(input.amount),
                    discount_amount: 0,
                    account_coa_id: "",
                    account_name: `Jatuh tempo ${dueDate}`,
                    target_coa_id: expenseCoaId,
                    category_name: input.title,
                    bill_title: input.title,
                    bill_or_installment_id: null,
                    payment_type: null,
                    period_key: resolvePaydayCycleKeyFromDate(dueDate),
                    planned_transfer_id: null,
                    transaction_date: dueDate,
                    due_date: dueDate,
                    note: input.note?.trim() || null,
                },
                familyCode,
                userId,
            );
            return { ok: true, draft: savedDraft };
        },
    }),

    createBudgetScheduleDraft: tool({
        description:
            "Buat draf pengaturan anggaran bulanan beserta jadwal rutin per minggu (mis. Bensin 400rb/bulan, 2x seminggu Minggu malam & Rabu malam @ Rp 50rb).",
        inputSchema: z.object({
            category_name: z.string().min(1),
            monthly_budget: z.number().int().positive(),
            frequency_per_week: z.number().int().min(1).max(14).optional(),
            days: z.array(z.string()).optional(),
            per_occurrence_amount: z.number().int().positive().optional(),
            note: z.string().max(240).optional(),
        }),
        execute: async (input) => {
            const catMatch = await matchCoaByNameOrId(input.category_name, undefined, ["EXPENSE"]);
            if (!catMatch.ok) return catMatch;
            const daysText = input.days?.length ? input.days.join(", ") : "";
            const freqText = input.frequency_per_week ? `${input.frequency_per_week}x/minggu` : "";
            const perOccText = input.per_occurrence_amount
                ? `@ ${formatRp(input.per_occurrence_amount)}`
                : "";
            const schedSummary = [freqText, daysText, perOccText].filter(Boolean).join(" · ");

            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT",
                    kind: "SET_BUDGET_SCHEDULE",
                    kind_label: KIND_LABELS.SET_BUDGET_SCHEDULE,
                    amount: input.monthly_budget,
                    jumlah_teks: formatRp(input.monthly_budget),
                    discount_amount: 0,
                    account_coa_id: "",
                    account_name: schedSummary || "Jadwal Anggaran",
                    target_coa_id: catMatch.coa.id,
                    category_name: catMatch.coa.name,
                    bill_or_installment_id: null,
                    payment_type: null,
                    period_key: new Date().toISOString().slice(0, 7),
                    planned_transfer_id: null,
                    transaction_date: new Date().toISOString().slice(0, 10),
                    budget_schedule: {
                        frequency_per_week: input.frequency_per_week,
                        days: input.days,
                        per_occurrence_amount: input.per_occurrence_amount,
                        note: input.note?.trim() || undefined,
                    },
                    note: schedSummary || input.note?.trim() || null,
                },
                familyCode,
                userId,
            );
            return { ok: true, draft: savedDraft };
        },
    }),

    getHotMoneySummary: tool({
        description:
            "Ambil ringkasan Kartu Kredit (Uang Panas): total limit, utang terpakai, sisa limit, dan tanggal jatuh tempo.",
        inputSchema: z.object({}),
        execute: async () => {
            const hm = await creditCardService.getHotMoneySummary();
            return {
                total_limit_teks: formatRp(hm.total_limit),
                terpakai_teks: formatRp(hm.used_balance),
                sisa_limit_teks: formatRp(hm.available_limit),
                jatuh_tempo_berikutnya: hm.next_due_date,
                catatan:
                    "Utang kartu kredit yang belum lunas mengurangi Uang Bebas. Sisa limit bukan uang tunai.",
            };
        },
    }),

    getRecentTransactions: tool({
        description:
            "Ambil riwayat transaksi terbaru pada siklus berjalan untuk dicek pengguna.",
        inputSchema: z.object({
            limit: z.number().int().min(1).max(30).default(10),
            year: z.number().int().optional(),
            month: z.number().int().min(1).max(12).optional(),
        }),
        execute: async ({ limit, year, month }) => {
            const dash = await dashboardService.getDashboard(
                year,
                month,
                "month",
                "family",
                undefined,
                familyCode,
            );
            return dash.recent_transactions.slice(0, limit).map((t) => ({
                tanggal: t.date,
                kategori: t.category_name,
                nominal_teks: formatRp(t.amount),
                catatan: t.description,
                pencatat: t.recorded_by ?? "-",
            }));
        },
    }),

    createInstallmentDraft: tool({
        description:
            "Buat draf cicilan multi-bulan / split cicilan (mis. split sisa SPayLater Rp 200rb jadi 3 bulan). Tidak menulis ke database sebelum pengguna menekan Simpan.",
        inputSchema: z.object({
            title: z.string().min(1).max(200),
            total_amount: z.number().int().positive(),
            tenor: z.number().int().min(2).max(60),
            start_period: z.string().regex(/^\d{4}-\d{2}$/),
            due_day: z.number().int().min(1).max(28).default(28),
            principal_per_month: z.number().int().min(0).optional(),
            interest_per_month: z.number().int().min(0).optional(),
            category_name: z.string().optional(),
            note: z.string().max(240).optional(),
        }),
        execute: async (input) => {
            let coaId: string | null = null;
            if (input.category_name) {
                const m = await matchCoaByNameOrId(input.category_name, undefined, ["EXPENSE"]);
                if (m.ok) coaId = m.coa.id;
            }
            const perMonth = Math.ceil(input.total_amount / input.tenor);
            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT",
                    kind: "CREATE_INSTALLMENT",
                    kind_label: KIND_LABELS.CREATE_INSTALLMENT,
                    amount: input.total_amount,
                    jumlah_teks: formatRp(input.total_amount),
                    discount_amount: 0,
                    account_coa_id: "",
                    account_name: `${input.tenor} bulan (~${formatRp(perMonth)}/bln)`,
                    target_coa_id: coaId,
                    category_name: input.title,
                    bill_title: input.title,
                    bill_or_installment_id: null,
                    payment_type: null,
                    period_key: input.start_period,
                    planned_transfer_id: null,
                    transaction_date: `${input.start_period}-${String(input.due_day).padStart(2, "0")}`,
                    tenor: input.tenor,
                    due_day: input.due_day,
                    principal_per_month: input.principal_per_month ?? null,
                    interest_per_month: input.interest_per_month ?? null,
                    note: input.note?.trim() || `Mulai ${input.start_period} · ${input.tenor}x cicilan`,
                },
                familyCode,
                userId,
            );
            return { ok: true, draft: savedDraft };
        },
    }),

    createUpdateBillDraft: tool({
        description:
            "Buat draf perubahan tagihan atau cicilan yang sudah ada (ubah nama, nominal, jatuh tempo, pokok/bunga).",
        inputSchema: z.object({
            bill_name: z.string().min(1),
            new_title: z.string().min(1).max(200).optional(),
            new_amount: z.number().int().positive().optional(),
            new_due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
            due_day: z.number().int().min(1).max(28).optional(),
            principal_per_month: z.number().int().min(0).optional(),
            interest_per_month: z.number().int().min(0).optional(),
        }),
        execute: async (input) => {
            const dash = await dashboardService.getDashboard(
                undefined,
                undefined,
                "month",
                "family",
                undefined,
                familyCode,
            );
            const q = input.bill_name.trim().toLowerCase();
            const matches = dash.active_bills_and_installments.filter((b) =>
                b.title.toLowerCase().includes(q),
            );
            if (matches.length === 0) {
                return { ok: false, error: `Tagihan "${input.bill_name}" tidak ditemukan di siklus aktif.` };
            }
            if (matches.length > 1) {
                return {
                    ok: false,
                    error: `Ada beberapa tagihan cocok: ${matches.map((m) => m.title).join(", ")}.`,
                };
            }
            const target = matches[0]!;
            const nextAmt = input.new_amount ?? target.amount;
            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT",
                    kind: "UPDATE_BILL",
                    kind_label: KIND_LABELS.UPDATE_BILL,
                    amount: nextAmt,
                    jumlah_teks: formatRp(nextAmt),
                    discount_amount: 0,
                    account_coa_id: "",
                    account_name: target.title,
                    target_coa_id: null,
                    category_name: input.new_title ?? target.title,
                    patch_title: input.new_title ?? null,
                    bill_or_installment_id: target.id,
                    payment_type: null,
                    period_key: target.period_key,
                    planned_transfer_id: null,
                    transaction_date: input.new_due_date ?? target.due_date,
                    due_date: input.new_due_date ?? null,
                    due_day: input.due_day ?? null,
                    principal_per_month: input.principal_per_month ?? null,
                    interest_per_month: input.interest_per_month ?? null,
                    note: `Ubah dari "${target.title}" (${formatRp(target.amount)})`,
                },
                familyCode,
                userId,
            );
            return { ok: true, draft: savedDraft };
        },
    }),

    createDeleteBillDraft: tool({
        description:
            "Buat draf penghapusan tagihan atau cicilan (eksekusi hanya setelah pengguna menekan Simpan).",
        inputSchema: z.object({
            bill_name: z.string().min(1),
        }),
        execute: async (input) => {
            const dash = await dashboardService.getDashboard(
                undefined,
                undefined,
                "month",
                "family",
                undefined,
                familyCode,
            );
            const q = input.bill_name.trim().toLowerCase();
            const matches = dash.active_bills_and_installments.filter((b) =>
                b.title.toLowerCase().includes(q),
            );
            if (matches.length === 0) {
                return { ok: false, error: `Tagihan "${input.bill_name}" tidak ditemukan di siklus aktif.` };
            }
            if (matches.length > 1) {
                return {
                    ok: false,
                    error: `Ada beberapa tagihan cocok: ${matches.map((m) => m.title).join(", ")}.`,
                };
            }
            const target = matches[0]!;
            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT",
                    kind: "DELETE_BILL",
                    kind_label: KIND_LABELS.DELETE_BILL,
                    amount: target.amount,
                    jumlah_teks: formatRp(target.amount),
                    discount_amount: 0,
                    account_coa_id: "",
                    account_name: "Akan dihapus dari daftar tagihan",
                    target_coa_id: null,
                    category_name: target.title,
                    bill_or_installment_id: target.id,
                    payment_type: null,
                    period_key: target.period_key,
                    planned_transfer_id: null,
                    transaction_date: target.due_date,
                    note: `Hapus "${target.title}" (${formatRp(target.amount)})`,
                },
                familyCode,
                userId,
            );
            return { ok: true, draft: savedDraft };
        },
    }),

    createCategoryDraft: tool({
        description:
            "Buat draf kategori atau anggaran bulanan BARU (mis. 'tambahkan anggaran baru Kopi 150rb/bulan').",
        inputSchema: z.object({
            name: z.string().min(1).max(120),
            monthly_budget: z.number().int().min(0).default(0),
            type: z.enum(["EXPENSE", "INCOME", "ASSET"]).default("EXPENSE"),
            parent_category_name: z.string().optional(),
            holder_name: z.string().optional(),
            is_family_budget: z.boolean().default(false),
            note: z.string().max(240).optional(),
        }),
        execute: async (input) => {
            let parentId: string | null = null;
            let parentName = "Kategori Utama";
            if (input.parent_category_name) {
                const pMatch = await matchCoaByNameOrId(
                    input.parent_category_name,
                    undefined,
                    [input.type],
                );
                if (!pMatch.ok) return pMatch;
                parentId = pMatch.coa.id;
                parentName = pMatch.coa.name;
            }
            const holderMatch = await resolveHolderByName(input.holder_name, familyCode);
            if (!holderMatch.ok) return holderMatch;
            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT",
                    kind: "CREATE_CATEGORY",
                    kind_label: KIND_LABELS.CREATE_CATEGORY,
                    amount: input.monthly_budget,
                    jumlah_teks: formatRp(input.monthly_budget),
                    discount_amount: 0,
                    account_coa_id: "",
                    account_name: `Induk: ${parentName}`,
                    target_coa_id: null,
                    parent_coa_id: parentId,
                    category_type: input.type,
                    category_name: input.name.trim(),
                    fund_holder_user_id: holderMatch.userId ?? null,
                    is_family_budget: input.is_family_budget,
                    bill_or_installment_id: null,
                    payment_type: null,
                    period_key: new Date().toISOString().slice(0, 7),
                    planned_transfer_id: null,
                    transaction_date: new Date().toISOString().slice(0, 10),
                    note:
                        input.note?.trim() ||
                        `${input.type} · ${holderMatch.label || "Keluarga"} · ${input.is_family_budget ? "Pos Bersama" : "Pribadi"}`,
                },
                familyCode,
                userId,
            );
            return { ok: true, draft: savedDraft };
        },
    }),

    createUpdateCategoryDraft: tool({
        description:
            "Buat draf perubahan kategori anggaran yang sudah ada (ubah nama, nominal bulanan, induk, atau pos Bersama).",
        inputSchema: z.object({
            category_name: z.string().min(1),
            new_name: z.string().min(1).max(120).optional(),
            new_monthly_budget: z.number().int().min(0).optional(),
            parent_category_name: z.string().optional(),
            holder_name: z.string().optional(),
            is_family_budget: z.boolean().optional(),
        }),
        execute: async (input) => {
            const cMatch = await matchCoaByNameOrId(input.category_name, undefined, [
                "EXPENSE",
                "INCOME",
                "ASSET",
            ]);
            if (!cMatch.ok) return cMatch;
            let parentId: string | undefined;
            if (input.parent_category_name) {
                const pMatch = await matchCoaByNameOrId(
                    input.parent_category_name,
                    undefined,
                    ["EXPENSE", "INCOME", "ASSET"],
                );
                if (!pMatch.ok) return pMatch;
                parentId = pMatch.coa.id;
            }
            const holderMatch = await resolveHolderByName(input.holder_name, familyCode);
            if (!holderMatch.ok) return holderMatch;
            const amt = input.new_monthly_budget ?? 0;
            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT",
                    kind: "UPDATE_CATEGORY",
                    kind_label: KIND_LABELS.UPDATE_CATEGORY,
                    amount: amt,
                    jumlah_teks: amt > 0 ? formatRp(amt) : "Tidak diubah",
                    discount_amount: 0,
                    account_coa_id: "",
                    account_name: cMatch.coa.name,
                    target_coa_id: cMatch.coa.id,
                    parent_coa_id: parentId,
                    category_name: input.new_name?.trim() || cMatch.coa.name,
                    patch_title: input.new_name?.trim() || null,
                    ...(holderMatch.userId !== undefined
                        ? { fund_holder_user_id: holderMatch.userId }
                        : {}),
                    is_family_budget: input.is_family_budget,
                    bill_or_installment_id: null,
                    payment_type: null,
                    period_key: new Date().toISOString().slice(0, 7),
                    planned_transfer_id: null,
                    transaction_date: new Date().toISOString().slice(0, 10),
                    note: `Ubah kategori "${cMatch.coa.name}"`,
                },
                familyCode,
                userId,
            );
            return { ok: true, draft: savedDraft };
        },
    }),

    createDeleteCategoryDraft: tool({
        description:
            "Buat draf penghapusan / penonaktifan kategori anggaran (eksekusi hanya setelah pengguna menekan Simpan).",
        inputSchema: z.object({
            category_name: z.string().min(1),
        }),
        execute: async (input) => {
            const cMatch = await matchCoaByNameOrId(input.category_name, undefined, [
                "EXPENSE",
                "INCOME",
                "ASSET",
            ]);
            if (!cMatch.ok) return cMatch;
            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT",
                    kind: "DELETE_CATEGORY",
                    kind_label: KIND_LABELS.DELETE_CATEGORY,
                    amount: 0,
                    jumlah_teks: "-",
                    discount_amount: 0,
                    account_coa_id: "",
                    account_name: "Akan dinonaktifkan",
                    target_coa_id: cMatch.coa.id,
                    category_name: cMatch.coa.name,
                    bill_or_installment_id: null,
                    payment_type: null,
                    period_key: new Date().toISOString().slice(0, 7),
                    planned_transfer_id: null,
                    transaction_date: new Date().toISOString().slice(0, 10),
                    note: `Nonaktifkan kategori "${cMatch.coa.name}"`,
                },
                familyCode,
                userId,
            );
            return { ok: true, draft: savedDraft };
        },
    }),

    createBorrowSavingsDraft: tool({
        description:
            "Buat draf pinjam dari Tabungan Keluarga (bukan hutang luar) beserta tenor cicilan pengembalian.",
        inputSchema: z.object({
            title: z.string().min(1).max(200),
            amount: z.number().int().positive(),
            tenor: z.number().int().min(1).max(60).default(3),
            target_account_name: z.string().min(1),
            loan_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        }),
        execute: async (input) => {
            const accMatch = await matchCoaByNameOrId(
                input.target_account_name,
                undefined,
                ["ASSET"],
            );
            if (!accMatch.ok) return accMatch;
            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT",
                    kind: "BORROW_SAVINGS",
                    kind_label: KIND_LABELS.BORROW_SAVINGS,
                    amount: input.amount,
                    jumlah_teks: formatRp(input.amount),
                    discount_amount: 0,
                    account_coa_id: accMatch.coa.id,
                    account_name: `Tabungan → ${accMatch.coa.name}`,
                    target_coa_id: null,
                    category_name: input.title,
                    bill_title: input.title,
                    tenor: input.tenor,
                    bill_or_installment_id: null,
                    payment_type: null,
                    period_key: input.loan_date.slice(0, 7),
                    planned_transfer_id: null,
                    transaction_date: input.loan_date,
                    note: `Cicilan kembali ${input.tenor} bulan (~${formatRp(Math.ceil(input.amount / input.tenor))}/bln)`,
                },
                familyCode,
                userId,
            );
            return { ok: true, draft: savedDraft };
        },
    }),

    createCreditCardRolloverDraft: tool({
        description:
            "Buat draf rollover / pemakaian Kartu Kredit (Uang Panas) ke rekening tujuan dengan biaya admin.",
        inputSchema: z.object({
            principal_amount: z.number().int().positive(),
            fee_amount: z.number().int().min(0).default(0),
            fee_paid_from: z.enum(["LIMIT", "BANK"]).default("LIMIT"),
            wallet_name: z.string().min(1),
            rollover_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            note: z.string().max(240).optional(),
        }),
        execute: async (input) => {
            const accMatch = await matchCoaByNameOrId(input.wallet_name, undefined, ["ASSET"]);
            if (!accMatch.ok) return accMatch;
            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT",
                    kind: "CC_ROLLOVER",
                    kind_label: KIND_LABELS.CC_ROLLOVER,
                    amount: input.principal_amount,
                    jumlah_teks: formatRp(input.principal_amount),
                    discount_amount: 0,
                    account_coa_id: accMatch.coa.id,
                    account_name: `CC → ${accMatch.coa.name}`,
                    target_coa_id: null,
                    category_name: "Rollover Kartu Kredit",
                    fee_amount: input.fee_amount,
                    fee_paid_from: input.fee_paid_from,
                    bill_or_installment_id: null,
                    payment_type: null,
                    period_key: input.rollover_date.slice(0, 7),
                    planned_transfer_id: null,
                    transaction_date: input.rollover_date,
                    note:
                        input.note?.trim() ||
                        `Fee ${formatRp(input.fee_amount)} dari ${input.fee_paid_from}`,
                },
                familyCode,
                userId,
            );
            return { ok: true, draft: savedDraft };
        },
    }),

    createSalaryScheduleDraft: tool({
        description:
            "Buat draf pengaturan jadwal nominal gaji bulanan mulai periode YYYY-MM tertentu.",
        inputSchema: z.object({
            effective_from: z.string().regex(/^\d{4}-\d{2}$/),
            amount: z.number().int().positive(),
        }),
        execute: async (input) => {
            const savedDraft = await moneyDraftService.createDraft(
                {
                    draft_id: `drf_${ulid()}`,
                    status: "DRAFT",
                    kind: "UPSERT_SALARY_SCHEDULE",
                    kind_label: KIND_LABELS.UPSERT_SALARY_SCHEDULE,
                    amount: input.amount,
                    jumlah_teks: formatRp(input.amount),
                    discount_amount: 0,
                    account_coa_id: "",
                    account_name: `Berlaku mulai ${input.effective_from}`,
                    target_coa_id: null,
                    category_name: "Jadwal Gaji Tetap",
                    effective_from: input.effective_from,
                    bill_or_installment_id: null,
                    payment_type: null,
                    period_key: input.effective_from,
                    planned_transfer_id: null,
                    transaction_date: `${input.effective_from}-28`,
                    note: `Nominal gaji proyeksi mulai siklus ${input.effective_from}`,
                },
                familyCode,
                userId,
            );
            return { ok: true, draft: savedDraft };
        },
    }),

    getFeatureNotes: tool({
        description:
            "Ambil checklist money_feature_notes (ide fitur keuangan yang akan dibuat nanti).",
        inputSchema: z.object({}),
        execute: async () => {
            const items = await featureNoteService.list(familyCode);
            return items.map((n) => ({
                id: n.id,
                judul: n.title,
                kategori: n.category,
                detail: n.detail ?? "",
                selesai: n.is_done,
            }));
        },
    }),

    addFeatureNote: tool({
        description:
            "Langsung simpan catatan ide fitur keuangan ke checklist money_feature_notes (bukan transaksi uang, aman langsung dicatat saat pengguna ingat di jalan).",
        inputSchema: z.object({
            title: z.string().min(1).max(255),
            detail: z.string().max(1000).optional(),
            category: z.string().max(64).default("Keuangan"),
        }),
        execute: async (input) => {
            const note = await featureNoteService.create({
                familyCode,
                title: input.title,
                detail: input.detail ?? null,
                category: input.category,
                createdByUserId: userId,
            });
            return {
                ok: true,
                pesan: `Ide fitur "${note.title}" sudah disimpan ke checklist Catatan Fitur.`,
            };
        },
    }),

    toggleFeatureNote: tool({
        description:
            "Tandai selesai atau belum selesai sebuah catatan ide fitur di checklist money_feature_notes.",
        inputSchema: z.object({
            title_query: z.string().min(1),
            is_done: z.boolean(),
        }),
        execute: async ({ title_query, is_done }) => {
            const all = await featureNoteService.list(familyCode);
            const q = title_query.trim().toLowerCase();
            const match = all.find((n) => n.title.toLowerCase().includes(q));
            if (!match) {
                return { ok: false, error: `Catatan fitur "${title_query}" tidak ditemukan.` };
            }
            const updated = await featureNoteService.update(match.id, familyCode, { is_done });
            return {
                ok: true,
                pesan: `Catatan "${updated.title}" ditandai ${is_done ? "selesai" : "belum selesai"}.`,
            };
        },
    }),

    controlTvDisplay: tool({
        description:
            "Kontrol tampilan dan suara Jarvis di Android TV keluarga (pindah menu, buka detail anggaran/cicilan, mode privasi angka, refresh data, atau bacakan teks di TV). Tidak mengubah data keuangan.",
        inputSchema: z.object({
            action: z.enum([
                "switch_page",
                "open_budget_detail",
                "open_bill_schedule",
                "speak",
                "set_privacy",
                "refresh",
            ]),
            page: z.enum(["overview", "bills", "budgets", "members"]).optional(),
            query: z.string().max(80).optional(),
            speech_text: z.string().max(240).optional(),
            hide_amounts: z.boolean().optional(),
        }),
        execute: async (input) => {
            if (input.action === "switch_page") {
                const page = input.page ?? "overview";
                await tvEventService.emit({
                    familyCode,
                    eventType: "SWITCH_PAGE",
                    payload: { page },
                    createdByUserId: userId,
                });
                return { ok: true, pesan: `Layar TV diarahkan ke menu ${page}.` };
            }
            if (input.action === "open_budget_detail") {
                const query = input.query?.trim() ?? "";
                await tvEventService.emit({
                    familyCode,
                    eventType: "OPEN_BUDGET_DETAIL",
                    payload: { query },
                    createdByUserId: userId,
                });
                return {
                    ok: true,
                    pesan: query
                        ? `Membuka rincian anggaran '${query}' di TV.`
                        : "Membuka halaman anggaran di TV.",
                };
            }
            if (input.action === "open_bill_schedule") {
                const query = input.query?.trim() ?? "";
                await tvEventService.emit({
                    familyCode,
                    eventType: "OPEN_BILL_SCHEDULE",
                    payload: { query },
                    createdByUserId: userId,
                });
                return {
                    ok: true,
                    pesan: query
                        ? `Membuka jadwal cicilan '${query}' di TV.`
                        : "Membuka halaman tagihan di TV.",
                };
            }
            if (input.action === "set_privacy") {
                const hide = input.hide_amounts ?? true;
                await tvEventService.emit({
                    familyCode,
                    eventType: "SET_PRIVACY",
                    payload: { hide_amounts: hide },
                    createdByUserId: userId,
                });
                return {
                    ok: true,
                    pesan: hide
                        ? "Nominal di layar TV disembunyikan."
                        : "Nominal di layar TV ditampilkan kembali.",
                };
            }
            if (input.action === "speak") {
                const text = input.speech_text?.trim() || "Laporan keuangan keluarga siap, Tuan Rayhan.";
                await tvEventService.emit({
                    familyCode,
                    eventType: "SPEAK",
                    payload: { text },
                    createdByUserId: userId,
                });
                return { ok: true, pesan: "Perintah suara Jarvis dikirim ke TV." };
            }
            await tvEventService.emit({
                familyCode,
                eventType: "REFRESH",
                payload: {},
                createdByUserId: userId,
            });
            return { ok: true, pesan: "TV diminta menyegarkan data terbaru." };
        },
    }),

    createIncomePlanTool: tool({
        description:
            "Catat rencana / target pemasukan di siklus berjalan atau berulang tiap bulan (mis. bonus, tunjangan, bansos, gaji).",
        inputSchema: z.object({
            title: z.string().min(2).max(160),
            planned_amount: z.number().positive(),
            income_source_name: z.string().optional(),
            wallet_name: z.string().optional(),
            is_recurring: z.boolean().optional(),
            period_key: z.string().optional(),
        }),
        execute: async (input) => {
            const active = resolveActivePaydayCycle();
            const periodKey = input.period_key?.trim() || active.cycle_key;
            const coas = await accountingDb
                .select()
                .from(accountingCoas)
                .where(eq(accountingCoas.isActive, true));
            const incMatch =
                coas.find(
                    (c) =>
                        c.type === "INCOME" &&
                        input.income_source_name &&
                        c.name.toLowerCase().includes(input.income_source_name.toLowerCase()),
                ) ?? coas.find((c) => c.type === "INCOME");
            const walletMatch =
                coas.find(
                    (c) =>
                        c.type === "ASSET" &&
                        input.wallet_name &&
                        c.name.toLowerCase().includes(input.wallet_name.toLowerCase()),
                ) ?? coas.find((c) => c.type === "ASSET");
            if (!incMatch) return { ok: false, pesan: "Sumber pemasukan (COA INCOME) tidak ditemukan." };
            const res = await incomeService.upsertIncomePlan({
                familyCode,
                period_key: periodKey,
                coa_id: incMatch.id,
                title: input.title,
                planned_amount: input.planned_amount,
                holder_user_id: userId,
                target_wallet_coa_id: walletMatch?.id ?? null,
                is_recurring: Boolean(input.is_recurring),
            });
            return {
                ok: true,
                plan_id: res.id,
                pesan: `Rencana pemasukan "${input.title}" sebesar Rp ${Math.round(input.planned_amount).toLocaleString("id-ID")} untuk siklus ${periodKey} berhasil dicatat${input.is_recurring ? " (berulang tiap siklus)" : ""}.`,
            };
        },
    }),

    confirmIncomePlanTool: tool({
        description:
            "Konfirmasi bahwa rencana pemasukan (gaji, bonus, dll) sudah benar-benar masuk ke rekening/wallet.",
        inputSchema: z.object({
            query: z.string().min(2).max(120),
            amount: z.number().positive().optional(),
            wallet_name: z.string().optional(),
        }),
        execute: async (input) => {
            const control = await incomeService.getIncomeControl({
                familyCode,
                scope: "family",
                userId,
            });
            const match = control.plans.find(
                (p) =>
                    p.status !== "RECEIVED" &&
                    (p.title.toLowerCase().includes(input.query.toLowerCase()) ||
                        p.coa_name.toLowerCase().includes(input.query.toLowerCase())),
            );
            if (!match) {
                return {
                    ok: false,
                    pesan: `Tidak ada rencana pemasukan belum cair yang cocok dengan "${input.query}".`,
                };
            }
            const coas = await accountingDb
                .select()
                .from(accountingCoas)
                .where(eq(accountingCoas.isActive, true));
            const walletMatch = input.wallet_name
                ? coas.find(
                      (c) =>
                          c.type === "ASSET" &&
                          c.name.toLowerCase().includes(input.wallet_name!.toLowerCase()),
                  )
                : undefined;
            const res = await incomeService.confirmIncomeReceived({
                familyCode,
                planId: match.id,
                amount: input.amount,
                walletCoaId: walletMatch?.id ?? match.target_wallet_coa_id ?? undefined,
            });
            return {
                ok: true,
                pesan: `Pemasukan "${match.title}" dikonfirmasi masuk (Rp ${res.received_amount.toLocaleString("id-ID")}).`,
            };
        },
    }),
    };
}

export const moneyAgentTools = createMoneyAgentTools();
