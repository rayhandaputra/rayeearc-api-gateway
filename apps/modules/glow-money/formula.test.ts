import { describe, expect, it } from "bun:test";
import { computeFormulaMetrics, resolveActivePaydayCycle, resolvePaydayCycle } from "./formula.service";

describe("Phase 2 Formula & Payday Cycle", () => {
    it("resolves active payday cycle: 1 Jan 2027 -> 28 Des 2026 - 27 Jan 2027 (2026-12)", () => {
        const cycle = resolveActivePaydayCycle(new Date(2027, 0, 1, 10, 0, 0));
        expect(cycle.cycle_key).toBe("2026-12");
        expect(cycle.start_date).toBe("2026-12-28");
        expect(cycle.end_date).toBe("2027-01-27");
        expect(cycle.label).toBe("28 Des 2026 - 27 Jan 2027");
    });

    it("resolves payday cycle on the 28th: 28 Des 2026 -> 2026-12", () => {
        const cycle = resolveActivePaydayCycle(new Date(2026, 11, 28, 10, 0, 0));
        expect(cycle.cycle_key).toBe("2026-12");
        expect(cycle.label).toBe("28 Des 2026 - 27 Jan 2027");
    });

    it("clamps active cycle before recording start (25 Des 2026) directly to 2026-12 (28 Des 2026 - 27 Jan 2027)", () => {
        const cycle = resolveActivePaydayCycle(new Date(2026, 11, 25, 10, 0, 0));
        expect(cycle.cycle_key).toBe("2026-12");
        expect(cycle.label).toBe("28 Des 2026 - 27 Jan 2027");
    });

    it("computes cycle 28 Des - 27 Jan: kas=0, gaji=5.497.000, anggaran=4.065.000, kantong=987.000, cicilan=837.133 -> Proyeksi Sisa = -392.133", () => {
        const res = computeFormulaMetrics({
            spendableCash: 0,
            savingsAssets: 0,
            unpaidBillsAndInstallments: 837133,
            unpaidCreditCardDebt: 0,
            otherLiabilities: 0,
            categoryBudgets: [{ budget: 4065000, spent: 0 }],
            pockets: [{ allocated: 987000, outFromCash: 0 }],
            unreceivedProjectedIncome: 5497000,
        });

        expect(res.dana_aman).toBe(-5889133);
        expect(res.proyeksi_sisa).toBe(-392133);
    });

    it("computes cycle 28 Jan - 27 Feb (gaji=6.045.000): before payday, after payday, and after paying cicilan 372.133", () => {
        // Before payday
        const beforePayday = computeFormulaMetrics({
            spendableCash: 0,
            savingsAssets: 0,
            unpaidBillsAndInstallments: 837133,
            unpaidCreditCardDebt: 0,
            otherLiabilities: 0,
            categoryBudgets: [{ budget: 4065000, spent: 0 }],
            pockets: [{ allocated: 987000, outFromCash: 0 }],
            unreceivedProjectedIncome: 6045000,
        });
        expect(beforePayday.dana_aman).toBe(-5889133);
        expect(beforePayday.proyeksi_sisa).toBe(155867);

        // After payday (gaji 6.045.000 masuk ke kas)
        const afterPayday = computeFormulaMetrics({
            spendableCash: 6045000,
            savingsAssets: 0,
            unpaidBillsAndInstallments: 837133,
            unpaidCreditCardDebt: 0,
            otherLiabilities: 0,
            categoryBudgets: [{ budget: 4065000, spent: 0 }],
            pockets: [{ allocated: 987000, outFromCash: 0 }],
            unreceivedProjectedIncome: 0,
        });
        expect(afterPayday.dana_aman).toBe(155867);
        expect(afterPayday.proyeksi_sisa).toBe(155867);

        // After paying cicilan 372.133 (kas turun 372.133, tagihan belum dibayar turun 372.133)
        const afterPaying = computeFormulaMetrics({
            spendableCash: 6045000 - 372133,
            savingsAssets: 0,
            unpaidBillsAndInstallments: 837133 - 372133,
            unpaidCreditCardDebt: 0,
            otherLiabilities: 0,
            categoryBudgets: [{ budget: 4065000, spent: 0 }],
            pockets: [{ allocated: 987000, outFromCash: 0 }],
            unreceivedProjectedIncome: 0,
        });
        expect(afterPaying.dana_aman).toBe(155867);
        expect(afterPaying.proyeksi_sisa).toBe(155867);
    });

    it("adding +1.000.000 to Tabungan (savingsAssets) does NOT raise Dana Aman, but increases Total Aset & Kekayaan Bersih", () => {
        const base = computeFormulaMetrics({
            spendableCash: 2000000,
            savingsAssets: 0,
            unpaidBillsAndInstallments: 0,
            unpaidCreditCardDebt: 0,
            otherLiabilities: 0,
            categoryBudgets: [{ budget: 1000000, spent: 0 }],
            pockets: [],
            unreceivedProjectedIncome: 0,
        });

        const withSavings = computeFormulaMetrics({
            spendableCash: 2000000,
            savingsAssets: 1000000,
            unpaidBillsAndInstallments: 0,
            unpaidCreditCardDebt: 0,
            otherLiabilities: 0,
            categoryBudgets: [{ budget: 1000000, spent: 0 }],
            pockets: [],
            unreceivedProjectedIncome: 0,
        });

        expect(withSavings.dana_aman).toBe(base.dana_aman);
        expect(withSavings.total_aset).toBe(base.total_aset + 1000000);
        expect(withSavings.kekayaan_bersih).toBe(base.kekayaan_bersih + 1000000);
    });

    it("spending with Credit Card within budget does NOT change Dana Aman", () => {
        const beforeCcSpend = computeFormulaMetrics({
            spendableCash: 5000000,
            savingsAssets: 0,
            unpaidBillsAndInstallments: 0,
            unpaidCreditCardDebt: 0,
            otherLiabilities: 0,
            categoryBudgets: [{ budget: 1000000, spent: 0 }],
            pockets: [],
            unreceivedProjectedIncome: 0,
        });

        // Spend 300.000 with CC: kas unchanged, utang_cc +300.000, spent +300.000 (sisa_anggaran -300.000)
        const afterCcSpend = computeFormulaMetrics({
            spendableCash: 5000000,
            savingsAssets: 0,
            unpaidBillsAndInstallments: 0,
            unpaidCreditCardDebt: 300000,
            otherLiabilities: 0,
            categoryBudgets: [{ budget: 1000000, spent: 300000 }],
            pockets: [],
            unreceivedProjectedIncome: 0,
        });

        expect(afterCcSpend.dana_aman).toBe(beforeCcSpend.dana_aman);
        expect(afterCcSpend.kekayaan_bersih).toBe(beforeCcSpend.kekayaan_bersih - 300000);
    });

    it("resolvePaydayCycle formats cycle labels properly", () => {
        expect(resolvePaydayCycle(2027, 1).label).toBe("28 Jan 2027 - 27 Feb 2027");
        expect(resolvePaydayCycle(2026, 12).label).toBe("28 Des 2026 - 27 Jan 2027");
    });

    it("enforces family projection reconciliation: proyeksi Suami + proyeksi Istri - pos Bersama = proyeksi Keluarga", () => {
        const husband = computeFormulaMetrics({
            spendableCash: 0,
            savingsAssets: 0,
            unpaidBillsAndInstallments: 0,
            unpaidCreditCardDebt: 0,
            otherLiabilities: 0,
            categoryBudgets: [{ budget: 400000, spent: 0 }],
            pockets: [],
            unreceivedProjectedIncome: 5497000,
            totalPosBersama: 3989133,
        });
        const wife = computeFormulaMetrics({
            spendableCash: 0,
            savingsAssets: 0,
            unpaidBillsAndInstallments: 0,
            unpaidCreditCardDebt: 0,
            otherLiabilities: 0,
            categoryBudgets: [{ budget: 1000000, spent: 0 }],
            pockets: [],
            unreceivedProjectedIncome: 0,
            totalPosBersama: 3989133,
        });
        const family = computeFormulaMetrics({
            spendableCash: 0,
            savingsAssets: 0,
            unpaidBillsAndInstallments: 837133,
            unpaidCreditCardDebt: 0,
            otherLiabilities: 0,
            categoryBudgets: [{ budget: 3565000, spent: 0 }],
            pockets: [{ allocated: 987000, outFromCash: 0 }],
            unreceivedProjectedIncome: 5497000,
        });

        const proyeksiSuami = husband.proyeksi_sisa - 1000000;
        const proyeksiIstri = wife.proyeksi_sisa + 1000000;
        expect(proyeksiSuami).toBe(4097000);
        expect(proyeksiIstri).toBe(0);
        expect(husband.total_pos_bersama).toBe(3989133);
        expect(proyeksiSuami + proyeksiIstri - husband.total_pos_bersama).toBe(family.proyeksi_sisa);
        expect(family.proyeksi_sisa).toBe(107867);
    });
});
