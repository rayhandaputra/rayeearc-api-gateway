import type { Handler } from "hono";
import { fail, HttpStatusCode } from "../../builder";

export const chatWithAgent: Handler = async (c) => {
    return c.json(
        fail("AI assistant temporarily disabled pending draft workflow"),
        HttpStatusCode.SERVICE_UNAVAILABLE,
    );
};
