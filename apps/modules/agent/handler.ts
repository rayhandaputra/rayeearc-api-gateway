import type { Handler } from "hono";
import { BadRequestError, handleEndpointError } from "../../builder";
import { AgentChatSchema } from "./constant";
import { AgentService } from "./service";

export const chatWithAgent: Handler = async (c) => {
    try {
        let rawBody: unknown;
        try {
            rawBody = await c.req.json();
        } catch {
            throw new BadRequestError("Invalid JSON request body");
        }

        const body = AgentChatSchema.parse(rawBody);
        return await AgentService.chat(body);
    } catch (error) {
        return handleEndpointError(c, error);
    }
};
