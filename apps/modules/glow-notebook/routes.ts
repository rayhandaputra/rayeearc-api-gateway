import { defineModuleRoutes } from "../../builder";
import { requireAuthSession } from "../glow-money/auth.middleware";
import { GLOW_NOTEBOOK_PREFIX } from "./constant";
import {
    createNotebookGroup,
    createNotebookPage,
    deleteNotebookGroup,
    deleteNotebookPage,
    deleteNotebookSection,
    listNotebookGroups,
    listNotebookPages,
    reorderNotebookGroups,
    reorderNotebookPages,
    updateNotebookGroup,
    updateNotebookPage,
} from "./handler";

export const glowNotebookRoutes = defineModuleRoutes(
    GLOW_NOTEBOOK_PREFIX,
    (r) => {
        r.get("/pages", listNotebookPages);
        r.post("/pages", createNotebookPage);
        r.patch("/pages/reorder", reorderNotebookPages);
        r.patch("/pages/:id", updateNotebookPage);
        r.delete("/pages/:id", deleteNotebookPage);

        r.get("/groups", listNotebookGroups);
        r.post("/groups", createNotebookGroup);
        r.patch("/groups/reorder", reorderNotebookGroups);
        r.patch("/groups/:id", updateNotebookGroup);
        r.delete("/groups/:id", deleteNotebookGroup);

        r.delete("/sections/:name", deleteNotebookSection);
    },
    [requireAuthSession],
);
