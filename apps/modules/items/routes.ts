import { defineModuleRoutes } from "../../builder";
import {
    createItem,
    deleteItem,
    getItem,
    getItemContext,
    listItems,
    updateItem,
} from "./handler";

export const itemsRoutes = defineModuleRoutes("/items", (r) => {
    r.get("/", listItems);
    r.get("/:id", getItem);
    r.get("/:id/context", getItemContext);
    r.post("/", createItem);
    r.patch("/:id", updateItem);
    r.delete("/:id", deleteItem);
});
