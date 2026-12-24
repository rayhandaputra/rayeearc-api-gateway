import { defineModuleRoutes } from "../../builder";
import {
    borrowFromSavings,
    createBill,
    createCategory,
    createExpense,
    createIncome,
    deleteBill,
    deleteCategory,
    executeCreditCardRollover,
    getBills,
    getDashboard,
    getMe,
    getSalaryTimeline,
    getTvFamilyHealth,
    listCategories,
    loginUser,
    logoutUser,
    payBill,
    payInstallment,
    transferInternalAllowance,
    transferToSavings,
    updateBill,
    updateCategory,
    upsertSalarySchedule,
} from "./handler";

export const glowMoneyRoutes = defineModuleRoutes("/api", (r) => {
    r.post("/auth/login", loginUser);
    r.post("/auth/logout", logoutUser);
    r.get("/auth/me", getMe);
    r.get("/dashboard", getDashboard);
    r.get("/salary/timeline", getSalaryTimeline);
    r.post("/salary/schedules", upsertSalarySchedule);
    r.post("/transactions/expense", createExpense);
    r.post("/transactions/income", createIncome);
    r.get("/bills", getBills);
    r.post("/bills", createBill);
    r.patch("/bills/:id", updateBill);
    r.delete("/bills/:id", deleteBill);
    r.post("/bills/pay", payBill);
    r.post("/debts/borrow-savings", borrowFromSavings);
    r.post("/debts/pay-installment", payInstallment);
    r.post("/credit-cards/rollover", executeCreditCardRollover);
    r.get("/categories", listCategories);
    r.post("/categories", createCategory);
    r.patch("/categories/:id", updateCategory);
    r.delete("/categories/:id", deleteCategory);
    r.post("/savings/transfer", transferToSavings);
    r.post("/allowances/nafkah", transferInternalAllowance);
    r.get("/tv/family-health", getTvFamilyHealth);
});
