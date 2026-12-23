import { defineEndpoint, HttpStatusCode } from "../../builder";
import {
    CreateItemSchema,
    ItemContextQuerySchema,
    ItemIdParamSchema,
    ListItemsQuerySchema,
    UpdateItemSchema,
} from "./constant";
import { ItemsService } from "./service";

export const listItems = defineEndpoint({
    query: ListItemsQuerySchema,
    run: ({ query }) => ItemsService.list(query),
});

export const getItem = defineEndpoint({
    params: ItemIdParamSchema,
    run: ({ params }) => ItemsService.findOrFail(params.id),
});

export const getItemContext = defineEndpoint({
    params: ItemIdParamSchema,
    query: ItemContextQuerySchema,
    run: ({ params, query }) =>
        ItemsService.getContextTree(params.id, query.maxDepth),
});

export const createItem = defineEndpoint({
    body: CreateItemSchema,
    status: HttpStatusCode.CREATED,
    run: ({ body }) => ItemsService.create(body),
});

export const updateItem = defineEndpoint({
    params: ItemIdParamSchema,
    body: UpdateItemSchema,
    run: ({ params, body }) => ItemsService.update(params.id, body),
});

export const deleteItem = defineEndpoint({
    params: ItemIdParamSchema,
    run: ({ params }) => ItemsService.remove(params.id),
});
