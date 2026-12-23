import { defineEndpoint, HttpStatusCode } from "../../builder";
import {
    CreateNotebookPageSchema,
    IdParamSchema,
    ReorderNotebookPagesSchema,
    UpdateNotebookPageSchema,
} from "./constant";
import { GlowNotebookService } from "./service";

export const listNotebookPages = defineEndpoint({
    run: () => GlowNotebookService.list(),
});

export const createNotebookPage = defineEndpoint({
    body: CreateNotebookPageSchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => GlowNotebookService.create(body),
});

export const updateNotebookPage = defineEndpoint({
    params: IdParamSchema,
    body: UpdateNotebookPageSchema,
    run: ({ params, body }) => GlowNotebookService.update(params.id, body),
});

export const reorderNotebookPages = defineEndpoint({
    body: ReorderNotebookPagesSchema,
    run: ({ body }) => GlowNotebookService.reorder(body.orderedIds),
});

export const deleteNotebookPage = defineEndpoint({
    params: IdParamSchema,
    run: ({ params }) => GlowNotebookService.remove(params.id),
});
