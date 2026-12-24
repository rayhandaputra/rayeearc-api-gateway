import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import type { ModuleRouteConfig } from "../../builder";
import { mcpAuthMiddleware } from "./auth.middleware";
import { mcpRateLimitMiddleware } from "./rate-limit.middleware";
import { createReadOnlyMcpServer } from "./tools";

const router = new Hono();

router.use("*", mcpAuthMiddleware, mcpRateLimitMiddleware);

router.all("/", async (c) => {
    const server = createReadOnlyMcpServer();
    const transport = new WebStandardStreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true,
    });

    await server.connect(transport);
    try {
        return await transport.handleRequest(c.req.raw);
    } finally {
        await transport.close();
        await server.close();
    }
});

export const mcpRoutes: ModuleRouteConfig = {
    prefix: "/mcp",
    router,
};
