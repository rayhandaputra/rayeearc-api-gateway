import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { CONFIG } from "../../config";

const allowedOrigins = CONFIG.corsOrigin
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

export const coreMiddlewares = () => [
    logger(),
    cors({
        origin: (origin) => {
            if (allowedOrigins.includes("*")) {
                return origin || "*";
            }
            if (!origin) {
                return allowedOrigins[0] ?? "*";
            }
            return allowedOrigins.includes(origin) ? origin : "";
        },
        credentials: true,
        allowMethods: ["GET", "POST", "PATCH", "DELETE", "PUT", "OPTIONS"],
        allowHeaders: [
            "X-App-ID",
            "X-App-Key",
            "X-App-Secret",
            "X-Session",
            "X-Token",
            "Content-Type",
            "Accept",
            "Authorization",
        ],
        exposeHeaders: ["Content-Length"],
        maxAge: 600,
    }),
];
