import { defineModuleRoutes } from "../../builder";
import { loginRateLimitMiddleware, requireAuthSession } from "./auth.middleware";
import {
    assignUserCoas,
    approveTvQrAuth,
    borrowFromSavings,
    cancelMoneyDraft,
    chatWithMoneyAgent,
    checkTvQrStatus,
    confirmSalary,
    createBill,
    createActorClaim,
    createCategory,
    createExpense,
    createFeatureNote,
    createIncome,
    createUser,
    deleteBill,
    deleteCategory,
    deleteFeatureNote,
    deleteUser,
    executeBatchTransfer,
    executeCreditCardRollover,
    executePlannedTransfer,
    getAllocationPlan,
    getBills,
    getDashboard,
    getMe,
    getOpeningBalancePreview,
    getSalaryTimeline,
    getTvEvents,
    getTvFamilyHealth,
    listActorClaims,
    listCategories,
    listFeatureNotes,
    listTvDevices,
    listUsers,
    loginFirebaseGoogle,
    loginUser,
    logoutUser,
    netOffActorClaims,
    payBill,
    payInstallment,
    postOpeningBalance,
    reverseJournal,
    revokeTvDevice,
    saveMoneyDraft,
    setBillVisibility,
    setHiddenBillMembers,
    startTvQrAuth,
    transferInternalAllowance,
    transferToSavings,
    updateActorClaim,
    updateBill,
    updateCategory,
    updateFeatureNote,
    updateUser,
    upsertSalarySchedule,
} from "./handler";

export const glowMoneyRoutes = defineModuleRoutes(
    "/api",
    (r) => {
    r.post("/auth/login", loginRateLimitMiddleware, loginUser);
    r.post("/auth/firebase-google", loginRateLimitMiddleware, loginFirebaseGoogle);
    r.post("/auth/logout", logoutUser);
    r.get("/auth/me", getMe);
    r.get("/dashboard", getDashboard);
    r.get("/salary/timeline", getSalaryTimeline);
    r.post("/salary/schedules", upsertSalarySchedule);
    r.post("/salary/confirm", confirmSalary);
    r.post("/transactions/expense", createExpense);
    r.post("/transactions/income", createIncome);
    r.get("/bills", getBills);
    r.post("/bills", createBill);
    r.patch("/bills/:id", updateBill);
    r.patch("/bills/:id/visibility", setBillVisibility);
    r.put("/bills/hidden-members", setHiddenBillMembers);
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
    r.post("/transfers/execute", executePlannedTransfer);
    r.post("/journals/:id/reverse", reverseJournal);
    r.post("/allowances/nafkah", transferInternalAllowance);
    r.post("/tv/auth/qr/start", loginRateLimitMiddleware, startTvQrAuth);
    r.get("/tv/auth/qr/status", checkTvQrStatus);
    r.post("/tv/auth/qr/approve", approveTvQrAuth);
    r.get("/tv/family-health", getTvFamilyHealth);
    r.get("/tv/events", getTvEvents);
    r.get("/tv/devices", listTvDevices);
    r.delete("/tv/devices/:id", revokeTvDevice);
    r.get("/users", listUsers);
    r.post("/users", createUser);
    r.patch("/users/:id", updateUser);
    r.delete("/users/:id", deleteUser);
    r.put("/users/:id/coas", assignUserCoas);
    r.get("/opening-balance/preview", getOpeningBalancePreview);
    r.post("/opening-balance/post", postOpeningBalance);
    r.post("/money/agent/chat", chatWithMoneyAgent);
    r.post("/money/drafts/:id/save", saveMoneyDraft);
    r.post("/money/drafts/:id/cancel", cancelMoneyDraft);
    r.get("/money/feature-notes", listFeatureNotes);
    r.post("/money/feature-notes", createFeatureNote);
    r.patch("/money/feature-notes/:id", updateFeatureNote);
    r.delete("/money/feature-notes/:id", deleteFeatureNote);
    r.get("/money/allocation-plan", getAllocationPlan);
    r.post("/money/batch-transfer", executeBatchTransfer);
    r.get("/money/actor-claims", listActorClaims);
    r.post("/money/actor-claims", createActorClaim);
    r.patch("/money/actor-claims/:id", updateActorClaim);
    r.post("/money/actor-claims/net-off", netOffActorClaims);
}, [requireAuthSession]);
