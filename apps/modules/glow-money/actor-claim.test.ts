import { describe, expect, test } from "bun:test";
import { computeClaimSummary } from "./actor-claim.service";

describe("Cross-Actor Claims & Anti-Incursion Net-Off", () => {
    test("computes Istri CC Bank Mega claims vs Suami-to-Istri claims accurately", () => {
        const summary = computeClaimSummary([
            // Istri owes Keluarga (CC Bank Mega): 74.500 + 107.000 = 181.500
            { debtor_label: "Istri", creditor_label: "CC Bank Mega (Keluarga)", amount: 74500, status: "DRAFT" },
            { debtor_label: "Istri", creditor_label: "CC Bank Mega (Keluarga)", amount: 107000, status: "NOTIFIED" },
            // Suami owes Istri: 50.000 + 25.000 + 25.000 = 100.000
            { debtor_label: "Suami", creditor_label: "Istri", amount: 50000, status: "NOTIFIED" },
            { debtor_label: "Suami", creditor_label: "Istri", amount: 25000, status: "NOTIFIED" },
            { debtor_label: "Suami", creditor_label: "Istri", amount: 25000, status: "NOTIFIED" },
            // Already settled claim is excluded
            { debtor_label: "Suami", creditor_label: "Istri", amount: 99000, status: "SETTLED" },
        ]);

        expect(summary.istri_owes_family).toBe(181500);
        expect(summary.suami_owes_istri).toBe(100000);
        expect(summary.net_istri_minus_suami).toBe(81500);
        expect(summary.draft_count).toBe(1);
        expect(summary.active_count).toBe(5);
    });
});
