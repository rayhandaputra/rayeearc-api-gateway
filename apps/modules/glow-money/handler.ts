import { defineEndpoint, HttpStatusCode } from "../../builder";
import {
    BillIdParamSchema,
    BillsQuerySchema,
    BorrowSavingsSchema,
    CategoryIdParamSchema,
    CategoryListQuerySchema,
    CreateBillSchema,
    CreateCategorySchema,
    CreateExpenseSchema,
    CreateIncomeSchema,
    CreditCardRolloverSchema,
    DashboardQuerySchema,
    PayBillSchema,
    PayInstallmentSchema,
    SalaryTimelineQuerySchema,
    SavingsTransferSchema,
    UpdateBillOrInstallmentSchema,
    UpdateCategorySchema,
    UpsertSalaryScheduleSchema,
} from "./constant";
import { categoryService } from "./category.service";
import { creditCardService } from "./credit-card.service";
import { dashboardService } from "./dashboard.service";
import { debtService } from "./debt.service";
import { salaryService } from "./salary.service";
import { transactionService } from "./transaction.service";

export const getDashboard = defineEndpoint({
    query: DashboardQuerySchema,
    run: ({ query }) => dashboardService.getDashboard(query.year, query.month, query.view),
});

export const getSalaryTimeline = defineEndpoint({
    query: SalaryTimelineQuerySchema,
    run: ({ query }) => salaryService.getTimeline(query.from, query.to),
});

export const upsertSalarySchedule = defineEndpoint({
    body: UpsertSalaryScheduleSchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => salaryService.upsertSchedule(body.effective_from, body.amount),
});

export const createExpense = defineEndpoint({
    body: CreateExpenseSchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => transactionService.createExpense(body),
});

export const createIncome = defineEndpoint({
    body: CreateIncomeSchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => transactionService.createIncome(body),
});

export const getBills = defineEndpoint({
    query: BillsQuerySchema,
    run: ({ query }) => transactionService.getBills(query.status),
});

export const createBill = defineEndpoint({
    body: CreateBillSchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => transactionService.createBill(body),
});

export const payBill = defineEndpoint({
    body: PayBillSchema,
    run: ({ body }) => transactionService.payBill(body),
});

export const updateBill = defineEndpoint({
    params: BillIdParamSchema,
    body: UpdateBillOrInstallmentSchema,
    run: ({ params, body }) => transactionService.updateBillOrInstallment(params.id, body),
});

export const deleteBill = defineEndpoint({
    params: BillIdParamSchema,
    run: ({ params }) => transactionService.deleteBillOrInstallment(params.id),
});

export const borrowFromSavings = defineEndpoint({
    body: BorrowSavingsSchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => debtService.borrowFromSavings(body),
});

export const payInstallment = defineEndpoint({
    body: PayInstallmentSchema,
    run: ({ body }) => debtService.payInstallment(body),
});

export const executeCreditCardRollover = defineEndpoint({
    body: CreditCardRolloverSchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => creditCardService.executeRollover(body),
});

export const listCategories = defineEndpoint({
    query: CategoryListQuerySchema,
    run: ({ query }) =>
        categoryService.listCategories({
            type: query.type,
            year: query.year,
            month: query.month,
        }),
});

export const createCategory = defineEndpoint({
    body: CreateCategorySchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => categoryService.createCategory(body),
});

export const updateCategory = defineEndpoint({
    params: CategoryIdParamSchema,
    body: UpdateCategorySchema,
    run: ({ params, body }) => categoryService.updateCategory(params.id, body),
});

export const deleteCategory = defineEndpoint({
    params: CategoryIdParamSchema,
    run: ({ params }) => categoryService.deleteCategory(params.id),
});

export const transferToSavings = defineEndpoint({
    body: SavingsTransferSchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => transactionService.transferToSavings(body),
});
