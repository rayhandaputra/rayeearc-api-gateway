import { tool } from "ai";
import { and, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { z } from "zod";
import { accountingCoas, accountingDb } from "../../core/database/accounting-db";
import { categoryService } from "./category.service";
import { dashboardService } from "./dashboard.service";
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
    SET_BUDGET_SCHEDULE: "Atur Jadwal Anggaran",
} as const;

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
            let resolvedPeriodKey = input.period_key ?? input.transaction_date.slice(0, 7);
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
            transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            note: z.string().max(240).optional(),
        }),
        execute: async (input) => {
            let expenseCoaId: string | null = null;
            if (input.category_name) {
                const m = await matchCoaByNameOrId(input.category_name, undefined, ["EXPENSE"]);
                if (m.ok) expenseCoaId = m.coa.id;
            }
            let galiLabel = "";
            if (input.gali_lobang_category_name) {
                const g = await matchCoaByNameOrId(input.gali_lobang_category_name, undefined, ["EXPENSE"]);
                if (g.ok) galiLabel = `Sementara dari budget ${g.coa.name}`;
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
                    period_key: input.transaction_date.slice(0, 7),
                    planned_transfer_id: null,
                    transaction_date: input.transaction_date,
                    due_date: input.transaction_date,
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
            "Buat draf tagihan atau hutang baru (mis. SPayLater 1 bulan). Tidak menulis ke database sebelum pengguna menekan Simpan.",
        inputSchema: z.object({
            title: z.string().min(1).max(200),
            amount: z.number().int().positive(),
            due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            category_name: z.string().optional(),
            note: z.string().max(240).optional(),
        }),
        execute: async (input) => {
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
                    account_name: `Jatuh tempo ${input.due_date}`,
                    target_coa_id: expenseCoaId,
                    category_name: input.title,
                    bill_title: input.title,
                    bill_or_installment_id: null,
                    payment_type: null,
                    period_key: input.due_date.slice(0, 7),
                    planned_transfer_id: null,
                    transaction_date: input.due_date,
                    due_date: input.due_date,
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
    };
}

export const moneyAgentTools = createMoneyAgentTools();
