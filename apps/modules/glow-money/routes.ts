import { defineModuleRoutes } from "../../builder";
import {
    borrowFromSavings,
    createBill,
    createExpense,
    createIncome,
    executeCreditCardRollover,
    getBills,
    getDashboard,
    getSalaryTimeline,
    payBill,
    payInstallment,
    upsertSalarySchedule,
} from "./handler";

export const glowMoneyRoutes = defineModuleRoutes("/api", (r) => {
    r.get("/dashboard", getDashboard);
    r.get("/salary/timeline", getSalaryTimeline);
    r.post("/salary/schedules", upsertSalarySchedule);
    r.post("/transactions/expense", createExpense);
    r.post("/transactions/income", createIncome);
    r.get("/bills", getBills);
    r.post("/bills", createBill);
    r.post("/bills/pay", payBill);
    r.post("/debts/borrow-savings", borrowFromSavings);
    r.post("/debts/pay-installment", payInstallment);
    r.post("/credit-cards/rollover", executeCreditCardRollover);
});
