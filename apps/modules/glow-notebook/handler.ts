import { defineEndpoint, HttpStatusCode } from "../../builder";
import type { SessionPayload } from "../glow-money/auth.service";
import {
    CreateNotebookGroupSchema,
    CreateNotebookPageSchema,
    IdParamSchema,
    ReorderNotebookGroupsSchema,
    ReorderNotebookPagesSchema,
    SectionParamSchema,
    UpdateNotebookGroupSchema,
    UpdateNotebookPageSchema,
} from "./constant";
import { GlowNotebookService } from "./service";

export const listNotebookPages = defineEndpoint({
    run: ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return GlowNotebookService.list(session?.family_code ?? "FAM_RAYHAN");
    },
});

export const createNotebookPage = defineEndpoint({
    body: CreateNotebookPageSchema,
    status: HttpStatusCode.CREATED,
    run: ({ c, body }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return GlowNotebookService.create(body, {
            familyCode: session?.family_code ?? "FAM_RAYHAN",
            userId: session?.user_id ?? null,
        });
    },
});

export const updateNotebookPage = defineEndpoint({
    params: IdParamSchema,
    body: UpdateNotebookPageSchema,
    run: ({ c, params, body }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return GlowNotebookService.update(params.id, body, session?.family_code ?? "FAM_RAYHAN");
    },
});

export const reorderNotebookPages = defineEndpoint({
    body: ReorderNotebookPagesSchema,
    run: ({ c, body }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return GlowNotebookService.reorder(body.orderedIds, session?.family_code ?? "FAM_RAYHAN");
    },
});

export const deleteNotebookPage = defineEndpoint({
    params: IdParamSchema,
    run: ({ c, params }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return GlowNotebookService.remove(params.id, session?.family_code ?? "FAM_RAYHAN");
    },
});

export const listNotebookGroups = defineEndpoint({
    run: ({ c }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return GlowNotebookService.listGroups(session?.family_code ?? "FAM_RAYHAN");
    },
});

export const createNotebookGroup = defineEndpoint({
    body: CreateNotebookGroupSchema,
    status: HttpStatusCode.CREATED,
    run: ({ c, body }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return GlowNotebookService.createGroup(body, {
            familyCode: session?.family_code ?? "FAM_RAYHAN",
            userId: session?.user_id ?? null,
        });
    },
});

export const updateNotebookGroup = defineEndpoint({
    params: IdParamSchema,
    body: UpdateNotebookGroupSchema,
    run: ({ c, params, body }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return GlowNotebookService.updateGroup(params.id, body, session?.family_code ?? "FAM_RAYHAN");
    },
});

export const reorderNotebookGroups = defineEndpoint({
    body: ReorderNotebookGroupsSchema,
    run: ({ c, body }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return GlowNotebookService.reorderGroups(body.orderedIds, session?.family_code ?? "FAM_RAYHAN");
    },
});

export const deleteNotebookGroup = defineEndpoint({
    params: IdParamSchema,
    run: ({ c, params }) => {
        const session = c.get("session") as SessionPayload | undefined;
        const mode = c.req.query("mode") === "cascade" ? "cascade" : "promote";
        return GlowNotebookService.deleteGroup(params.id, mode, session?.family_code ?? "FAM_RAYHAN");
    },
});

export const deleteNotebookSection = defineEndpoint({
    params: SectionParamSchema,
    run: ({ c, params }) => {
        const session = c.get("session") as SessionPayload | undefined;
        return GlowNotebookService.deleteSection(params.name, session?.family_code ?? "FAM_RAYHAN");
    },
});
