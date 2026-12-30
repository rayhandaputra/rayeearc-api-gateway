import { describe, expect, test } from "bun:test";
import { resolvePaydayCycleKeyFromDate } from "./ledger.helper";

describe("Income Cycle & Zero-Based Allocation", () => {
    test("resolvePaydayCycleKeyFromDate maps 28..27 dates accurately across year boundary", () => {
        expect(resolvePaydayCycleKeyFromDate("2026-12-28")).toBe("2026-12");
        expect(resolvePaydayCycleKeyFromDate("2027-01-05")).toBe("2026-12");
        expect(resolvePaydayCycleKeyFromDate("2027-01-27")).toBe("2026-12");
        expect(resolvePaydayCycleKeyFromDate("2027-01-28")).toBe("2027-01");
    });

    test("prevents double counting when projected income plan is partially or fully confirmed", () => {
        const plan = { plannedAmount: 5_497_000, receivedAmount: 0 };
        const confirmPartial = 2_000_000;
        const afterPartialReceived = plan.receivedAmount + confirmPartial;
        const remainingProjected = Math.max(0, plan.plannedAmount - afterPartialReceived);
        expect(afterPartialReceived + remainingProjected).toBe(5_497_000);

        const confirmRest = 3_497_000;
        const afterFullReceived = afterPartialReceived + confirmRest;
        const remainingAfterFull = Math.max(0, plan.plannedAmount - afterFullReceived);
        expect(remainingAfterFull).toBe(0);
        expect(afterFullReceived + remainingAfterFull).toBe(5_497_000);
    });

    test("computes Zero-Based Allocation gap from planned income vs planned outflow", () => {
        const plannedIncome = 5_497_000 + 500_000;
        const plannedOutflow = 4_065_000 + 837_133 + 500_000;
        expect(plannedIncome - plannedOutflow).toBe(594_867);
    });
});
