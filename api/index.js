var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// apps/vercel.ts
import { handle } from "hono/vercel";

// app.ts
import { Hono as Hono2 } from "hono";

// apps/builder/endpoint.ts
import { ZodError } from "zod";

// apps/builder/http-status.ts
var HttpStatusCode = /* @__PURE__ */ ((HttpStatusCode2) => {
  HttpStatusCode2[HttpStatusCode2["CONTINUE"] = 100] = "CONTINUE";
  HttpStatusCode2[HttpStatusCode2["SWITCHING_PROTOCOLS"] = 101] = "SWITCHING_PROTOCOLS";
  HttpStatusCode2[HttpStatusCode2["PROCESSING"] = 102] = "PROCESSING";
  HttpStatusCode2[HttpStatusCode2["OK"] = 200] = "OK";
  HttpStatusCode2[HttpStatusCode2["CREATED"] = 201] = "CREATED";
  HttpStatusCode2[HttpStatusCode2["ACCEPTED"] = 202] = "ACCEPTED";
  HttpStatusCode2[HttpStatusCode2["NON_AUTHORITATIVE_INFORMATION"] = 203] = "NON_AUTHORITATIVE_INFORMATION";
  HttpStatusCode2[HttpStatusCode2["NO_CONTENT"] = 204] = "NO_CONTENT";
  HttpStatusCode2[HttpStatusCode2["RESET_CONTENT"] = 205] = "RESET_CONTENT";
  HttpStatusCode2[HttpStatusCode2["PARTIAL_CONTENT"] = 206] = "PARTIAL_CONTENT";
  HttpStatusCode2[HttpStatusCode2["MULTI_STATUS"] = 207] = "MULTI_STATUS";
  HttpStatusCode2[HttpStatusCode2["ALREADY_REPORTED"] = 208] = "ALREADY_REPORTED";
  HttpStatusCode2[HttpStatusCode2["IM_USED"] = 226] = "IM_USED";
  HttpStatusCode2[HttpStatusCode2["MULTIPLE_CHOICES"] = 300] = "MULTIPLE_CHOICES";
  HttpStatusCode2[HttpStatusCode2["MOVED_PERMANENTLY"] = 301] = "MOVED_PERMANENTLY";
  HttpStatusCode2[HttpStatusCode2["FOUND"] = 302] = "FOUND";
  HttpStatusCode2[HttpStatusCode2["SEE_OTHER"] = 303] = "SEE_OTHER";
  HttpStatusCode2[HttpStatusCode2["NOT_MODIFIED"] = 304] = "NOT_MODIFIED";
  HttpStatusCode2[HttpStatusCode2["USE_PROXY"] = 305] = "USE_PROXY";
  HttpStatusCode2[HttpStatusCode2["SWITCH_PROXY"] = 306] = "SWITCH_PROXY";
  HttpStatusCode2[HttpStatusCode2["TEMPORARY_REDIRECT"] = 307] = "TEMPORARY_REDIRECT";
  HttpStatusCode2[HttpStatusCode2["PERMANENT_REDIRECT"] = 308] = "PERMANENT_REDIRECT";
  HttpStatusCode2[HttpStatusCode2["BAD_REQUEST"] = 400] = "BAD_REQUEST";
  HttpStatusCode2[HttpStatusCode2["UNAUTHORIZED"] = 401] = "UNAUTHORIZED";
  HttpStatusCode2[HttpStatusCode2["PAYMENT_REQUIRED"] = 402] = "PAYMENT_REQUIRED";
  HttpStatusCode2[HttpStatusCode2["FORBIDDEN"] = 403] = "FORBIDDEN";
  HttpStatusCode2[HttpStatusCode2["NOT_FOUND"] = 404] = "NOT_FOUND";
  HttpStatusCode2[HttpStatusCode2["METHOD_NOT_ALLOWED"] = 405] = "METHOD_NOT_ALLOWED";
  HttpStatusCode2[HttpStatusCode2["NOT_ACCEPTABLE"] = 406] = "NOT_ACCEPTABLE";
  HttpStatusCode2[HttpStatusCode2["PROXY_AUTHENTICATION_REQUIRED"] = 407] = "PROXY_AUTHENTICATION_REQUIRED";
  HttpStatusCode2[HttpStatusCode2["REQUEST_TIMEOUT"] = 408] = "REQUEST_TIMEOUT";
  HttpStatusCode2[HttpStatusCode2["CONFLICT"] = 409] = "CONFLICT";
  HttpStatusCode2[HttpStatusCode2["GONE"] = 410] = "GONE";
  HttpStatusCode2[HttpStatusCode2["LENGTH_REQUIRED"] = 411] = "LENGTH_REQUIRED";
  HttpStatusCode2[HttpStatusCode2["PRECONDITION_FAILED"] = 412] = "PRECONDITION_FAILED";
  HttpStatusCode2[HttpStatusCode2["PAYLOAD_TOO_LARGE"] = 413] = "PAYLOAD_TOO_LARGE";
  HttpStatusCode2[HttpStatusCode2["URI_TOO_LONG"] = 414] = "URI_TOO_LONG";
  HttpStatusCode2[HttpStatusCode2["UNSUPPORTED_MEDIA_TYPE"] = 415] = "UNSUPPORTED_MEDIA_TYPE";
  HttpStatusCode2[HttpStatusCode2["RANGE_NOT_SATISFIABLE"] = 416] = "RANGE_NOT_SATISFIABLE";
  HttpStatusCode2[HttpStatusCode2["EXPECTATION_FAILED"] = 417] = "EXPECTATION_FAILED";
  HttpStatusCode2[HttpStatusCode2["I_AM_A_TEAPOT"] = 418] = "I_AM_A_TEAPOT";
  HttpStatusCode2[HttpStatusCode2["MISDIRECTED_REQUEST"] = 421] = "MISDIRECTED_REQUEST";
  HttpStatusCode2[HttpStatusCode2["UNPROCESSABLE_ENTITY"] = 422] = "UNPROCESSABLE_ENTITY";
  HttpStatusCode2[HttpStatusCode2["LOCKED"] = 423] = "LOCKED";
  HttpStatusCode2[HttpStatusCode2["FAILED_DEPENDENCY"] = 424] = "FAILED_DEPENDENCY";
  HttpStatusCode2[HttpStatusCode2["UPGRADE_REQUIRED"] = 426] = "UPGRADE_REQUIRED";
  HttpStatusCode2[HttpStatusCode2["PRECONDITION_REQUIRED"] = 428] = "PRECONDITION_REQUIRED";
  HttpStatusCode2[HttpStatusCode2["TOO_MANY_REQUESTS"] = 429] = "TOO_MANY_REQUESTS";
  HttpStatusCode2[HttpStatusCode2["REQUEST_HEADER_FIELDS_TOO_LARGE"] = 431] = "REQUEST_HEADER_FIELDS_TOO_LARGE";
  HttpStatusCode2[HttpStatusCode2["UNAVAILABLE_FOR_LEGAL_REASONS"] = 451] = "UNAVAILABLE_FOR_LEGAL_REASONS";
  HttpStatusCode2[HttpStatusCode2["INTERNAL_SERVER_ERROR"] = 500] = "INTERNAL_SERVER_ERROR";
  HttpStatusCode2[HttpStatusCode2["NOT_IMPLEMENTED"] = 501] = "NOT_IMPLEMENTED";
  HttpStatusCode2[HttpStatusCode2["BAD_GATEWAY"] = 502] = "BAD_GATEWAY";
  HttpStatusCode2[HttpStatusCode2["SERVICE_UNAVAILABLE"] = 503] = "SERVICE_UNAVAILABLE";
  HttpStatusCode2[HttpStatusCode2["GATEWAY_TIMEOUT"] = 504] = "GATEWAY_TIMEOUT";
  HttpStatusCode2[HttpStatusCode2["HTTP_VERSION_NOT_SUPPORTED"] = 505] = "HTTP_VERSION_NOT_SUPPORTED";
  HttpStatusCode2[HttpStatusCode2["VARIANT_ALSO_NEGOTIATES"] = 506] = "VARIANT_ALSO_NEGOTIATES";
  HttpStatusCode2[HttpStatusCode2["INSUFFICIENT_STORAGE"] = 507] = "INSUFFICIENT_STORAGE";
  HttpStatusCode2[HttpStatusCode2["LOOP_DETECTED"] = 508] = "LOOP_DETECTED";
  HttpStatusCode2[HttpStatusCode2["NOT_EXTENDED"] = 510] = "NOT_EXTENDED";
  HttpStatusCode2[HttpStatusCode2["NETWORK_AUTHENTICATION_REQUIRED"] = 511] = "NETWORK_AUTHENTICATION_REQUIRED";
  return HttpStatusCode2;
})(HttpStatusCode || {});
var http_status_default = HttpStatusCode;

// apps/builder/errors.ts
var AppError = class extends Error {
  statusCode;
  details;
  constructor(message, statusCode = http_status_default.BAD_REQUEST, details) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.details = details;
  }
};
var BadRequestError = class extends AppError {
  constructor(message = "Bad request", details) {
    super(message, http_status_default.BAD_REQUEST, details);
  }
};
var ForbiddenError = class extends AppError {
  constructor(message = "Forbidden", details) {
    super(message, http_status_default.FORBIDDEN, details);
  }
};
var NotFoundError = class extends AppError {
  constructor(message = "Resource not found", details) {
    super(message, http_status_default.NOT_FOUND, details);
  }
};
var ConflictError = class extends AppError {
  constructor(message = "Conflict", details) {
    super(message, http_status_default.CONFLICT, details);
  }
};

// apps/config/index.ts
var envSource = typeof Bun !== "undefined" ? Bun.env : process.env;
var env = envSource.ENV || envSource.NODE_ENV || "development";
var CONFIG = {
  port: Number(envSource.PORT || 3109),
  env,
  isProduction: env === "production",
  corsOrigin: envSource.CORS_ORIGIN?.trim() || "*",
  version: {
    code: envSource.VERSION_CODE || "1",
    name: envSource.VERSION_NAME || "0.0.1"
  }
};

// apps/builder/response.ts
var buildResponse = ({
  status = "success",
  error_message = null,
  data = null,
  meta
}) => {
  const payload = {
    status,
    error_message,
    data,
    version: CONFIG.version
  };
  if (meta) payload.meta = meta;
  return payload;
};
var ok = (data, meta) => buildResponse({ status: "success", data, meta });
var fail = (error_message, details) => buildResponse({
  status: "error",
  error_message,
  data: details ?? null
});
var escapeHtml = (text2) => text2.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
var formatWibDate = (date = /* @__PURE__ */ new Date()) => {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1e3);
  const pad = (n) => String(n).padStart(2, "0");
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())} ${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}:${pad(wib.getUTCSeconds())}`;
};
var extractErrorDetails = (error) => {
  if (error instanceof Error) {
    return {
      message: error.message || error.name || "Tidak diketahui",
      stack: error.stack ?? ""
    };
  }
  if (typeof error === "string") {
    return { message: error || "Tidak diketahui", stack: "" };
  }
  try {
    return { message: JSON.stringify(error) || "Tidak diketahui", stack: "" };
  } catch {
    return { message: "Tidak diketahui", stack: "" };
  }
};
var ErrorCatch = async ({
  error,
  code,
  path,
  method
}) => {
  const prefix = method && path ? `[${method} ${path}]` : "[API]";
  console.error(`${prefix} Error ${code}:`, error);
  const envSource2 = typeof Bun !== "undefined" ? Bun.env : process.env;
  const botToken = envSource2.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = envSource2.TELEGRAM_CHAT_ID?.trim();
  if (!botToken || !chatId) return;
  try {
    const dateLog = formatWibDate();
    const { message, stack } = extractErrorDetails(error);
    let telegramMessage = `<b>\u{1F6A8} ERROR ALERT</b>
`;
    telegramMessage += `\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501
`;
    telegramMessage += `\u{1F4F1} <b>App Name:</b> <code>RAYEEARC API GATEWAY</code>
`;
    telegramMessage += `\u{1F310} <b>Env:</b> <code>${escapeHtml(CONFIG.env || "development")}</code>
`;
    telegramMessage += `\u{1F552} <b>Time:</b> <code>${dateLog}</code>
`;
    telegramMessage += `\u{1F522} <b>Code:</b> <code>${code}</code>
`;
    if (method || path) {
      telegramMessage += `\u{1F517} <b>Endpoint:</b> <code>${escapeHtml(`${method ?? ""} ${path ?? ""}`.trim())}</code>
`;
    }
    telegramMessage += `\u274C <b>Message:</b> <code>${escapeHtml(message)}</code>
`;
    if (stack) {
      const trimmedStack = stack.length > 2500 ? `${stack.slice(0, 2500)}...` : stack;
      telegramMessage += `\u{1F4E6} <b>Payload Data:</b>
<pre>${escapeHtml(trimmedStack)}</pre>
`;
    }
    telegramMessage += `\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501`;
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: telegramMessage,
        parse_mode: "HTML"
      })
    });
    if (!res.ok) {
      console.error("Telegram send error:", res.status, await res.text().catch(() => ""));
    }
  } catch (err) {
    console.error("Telegram send error:", err instanceof Error ? err.message : err);
  }
};

// apps/builder/endpoint.ts
var isApiEnvelope = (val) => typeof val === "object" && val !== null && "status" in val && "version" in val && "data" in val;
var checkPermission = (user, required) => {
  if (!required) return;
  const needed = Array.isArray(required) ? required : [required];
  const owned = user?.permissions ?? [];
  const allowed = needed.some((perm) => owned.includes(perm));
  if (!allowed) {
    throw new ForbiddenError("Insufficient permissions");
  }
};
var handleEndpointError = async (c, error) => {
  if (error instanceof ZodError) {
    return c.json(
      fail("Validation error", error.flatten()),
      http_status_default.BAD_REQUEST
    );
  }
  if (error instanceof AppError) {
    return c.json(
      fail(error.message, error.details),
      error.statusCode
    );
  }
  await ErrorCatch({
    error,
    code: http_status_default.INTERNAL_SERVER_ERROR,
    method: c.req.method,
    path: c.req.path
  });
  return c.json(
    fail("Internal server error"),
    http_status_default.INTERNAL_SERVER_ERROR
  );
};
var defineEndpoint = (config2) => {
  return async (c) => {
    try {
      const user = c.get("user") ?? null;
      checkPermission(user, config2.can);
      let parsedBody = void 0;
      if (config2.body) {
        let rawBody;
        try {
          rawBody = await c.req.json();
        } catch {
          throw new BadRequestError("Invalid JSON request body");
        }
        parsedBody = config2.body.parse(rawBody);
      }
      const rawQuery = c.req.query();
      const parsedQuery = config2.query ? config2.query.parse(rawQuery) : rawQuery;
      const rawParams = c.req.param();
      const parsedParams = config2.params ? config2.params.parse(rawParams) : rawParams;
      const result = await config2.run({
        c,
        body: parsedBody,
        query: parsedQuery,
        params: parsedParams,
        user
      });
      const status = config2.status ?? http_status_default.OK;
      const payload = isApiEnvelope(result) ? result : ok(result);
      return c.json(payload, status);
    } catch (error) {
      return handleEndpointError(c, error);
    }
  };
};

// apps/builder/router.ts
import { Hono } from "hono";
var defineModuleRoutes = (prefix, register, middlewares = []) => {
  const router = new Hono();
  for (const mw of middlewares) {
    router.use("*", mw);
  }
  register(router);
  return { prefix, router };
};

// apps/config/ai.ts
var env2 = typeof Bun !== "undefined" ? Bun.env : process.env;
var AI_CONFIG = {
  apiKey: (env2.AI_API_KEY ?? "").trim(),
  baseURL: env2.AI_BASE_URL?.trim() || void 0,
  model: env2.AI_MODEL?.trim() || "gpt-4o-mini"
};

// apps/core/database/connection.ts
import { Sequelize } from "sequelize";
import * as pg from "pg";

// apps/config/databases.ts
var getEnvSource = () => typeof Bun !== "undefined" ? Bun.env : process.env;
function resolveMainDatabaseConfig(envVars = getEnvSource()) {
  const env3 = envVars.ENV || envVars.NODE_ENV || "development";
  const isProduction = env3 === "production";
  const connectionUrl = (isProduction ? envVars.PRODUCTION_DATABASE_URL || envVars.DATABASE_URL || "" : envVars.DATABASE_URL || "").trim();
  const rejectUnauthorized = envVars.DB_SSL_REJECT_UNAUTHORIZED !== "false";
  if (connectionUrl) {
    let parsed;
    try {
      parsed = new URL(connectionUrl);
    } catch {
      throw new Error(
        "Invalid PostgreSQL connection URL in database configuration."
      );
    }
    if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
      throw new Error(
        "Unsupported database protocol; expected postgres:// or postgresql://."
      );
    }
    const sslMode = parsed.searchParams.get("sslmode");
    const sslEnabled2 = envVars.DB_SSL === "false" ? false : isProduction || sslMode === "require" || sslMode === "verify-ca" || sslMode === "verify-full" || envVars.DB_SSL === "true";
    return {
      url: connectionUrl,
      username: decodeURIComponent(parsed.username || ""),
      password: decodeURIComponent(parsed.password || ""),
      host: parsed.hostname,
      database: parsed.pathname.replace(/^\//, "") || "postgres",
      port: Number(parsed.port || 5432),
      ssl: sslEnabled2,
      dialect: "postgres",
      dialectOptions: sslEnabled2 ? { ssl: { require: true, rejectUnauthorized } } : {}
    };
  }
  const sslEnabled = isProduction ? envVars.DB_SSL !== "false" : envVars.DB_SSL === "true";
  return {
    username: envVars.DB_USERNAME || "postgres",
    password: envVars.DB_PASSWORD || "",
    host: envVars.DB_HOST || "127.0.0.1",
    database: envVars.DB_NAME || "rayeearc",
    port: Number(envVars.DB_PORT || 5432),
    ssl: sslEnabled,
    dialect: "postgres",
    dialectOptions: sslEnabled ? { ssl: { require: true, rejectUnauthorized } } : {}
  };
}
var databases = {
  main: resolveMainDatabaseConfig()
};
var DB_CONFIG = {
  url: (getEnvSource().DATABASE_URL ?? "").trim(),
  schema: "rayeearc"
};

// apps/core/database/connection.ts
var dbOptions = {
  dialect: "postgres",
  dialectModule: pg,
  logging: CONFIG.env === "development" ? console.log : false
};
var { url, ...mainConfig } = databases.main;
var SequelizeConnection = {
  main: url ? new Sequelize(url, {
    ...dbOptions,
    dialectOptions: mainConfig.dialectOptions
  }) : new Sequelize({
    ...mainConfig,
    ...dbOptions
  })
};

// apps/core/database/drizzle.ts
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

// apps/core/database/schema.ts
var schema_exports = {};
__export(schema_exports, {
  domains: () => domains,
  itemLinks: () => itemLinks,
  itemLogs: () => itemLogs,
  itemStatusEnum: () => itemStatusEnum,
  itemTypeEnum: () => itemTypeEnum,
  items: () => items,
  rayeearcSchema: () => rayeearcSchema
});
import { sql } from "drizzle-orm";
import {
  index,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uuid
} from "drizzle-orm/pg-core";
var rayeearcSchema = pgSchema("rayeearc");
var itemStatusEnum = rayeearcSchema.enum("item_status", [
  "inbox",
  "active",
  "parked",
  "reference",
  "done",
  "archived"
]);
var itemTypeEnum = rayeearcSchema.enum("item_type", [
  "note",
  "idea",
  "project",
  "learning",
  "decision",
  "task"
]);
var domains = rayeearcSchema.table("domains", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  systemPromptHint: text("system_prompt_hint"),
  color: text("color"),
  icon: text("icon"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});
var items = rayeearcSchema.table(
  "items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    domainId: uuid("domain_id").references(() => domains.id, {
      onDelete: "set null"
    }),
    parentId: uuid("parent_id").references(() => items.id, {
      onDelete: "set null"
    }),
    title: text("title").notNull(),
    summary: text("summary"),
    content: text("content"),
    type: itemTypeEnum("type").default("note").notNull(),
    status: itemStatusEnum("status").default("inbox").notNull(),
    nextMicroStep: text("next_micro_step"),
    tags: text("tags").array().default(sql`'{}'::text[]`).notNull(),
    metadata: jsonb("metadata").$type().default({}).notNull(),
    lastTouchedAt: timestamp("last_touched_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("idx_items_metadata_gin").using("gin", table.metadata),
    index("idx_items_domain_id").on(table.domainId),
    index("idx_items_parent_id").on(table.parentId),
    index("idx_items_status").on(table.status)
  ]
);
var itemLinks = rayeearcSchema.table(
  "item_links",
  {
    sourceId: uuid("source_id").notNull().references(() => items.id, { onDelete: "cascade" }),
    targetId: uuid("target_id").notNull().references(() => items.id, { onDelete: "cascade" }),
    relation: text("relation").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    primaryKey({
      columns: [table.sourceId, table.targetId, table.relation]
    })
  ]
);
var itemLogs = rayeearcSchema.table("item_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  itemId: uuid("item_id").notNull().references(() => items.id, { onDelete: "cascade" }),
  action: text("action").notNull(),
  source: text("source").default("system").notNull(),
  note: text("note"),
  payload: jsonb("payload").$type().default({}).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});

// apps/core/database/drizzle.ts
var sql2 = neon(DB_CONFIG.url);
var db = drizzle(sql2, { schema: schema_exports });

// apps/core/database/base-model.ts
import { createHash } from "node:crypto";
import { DataTypes } from "sequelize";
import { ulid } from "ulid";
var STANDARD_KEYS = /* @__PURE__ */ new Set(["id", "created_on", "modified_on", "deleted", "checksum"]);
var sortCanonical = (value) => {
  if (Array.isArray(value)) return value.map(sortCanonical);
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === "object") {
    return Object.keys(value).sort().reduce((acc, key) => {
      acc[key] = sortCanonical(value[key]);
      return acc;
    }, {});
  }
  return value;
};
var computeChecksum = (payload) => {
  const domainPayload = {};
  for (const [key, val] of Object.entries(payload)) {
    if (!STANDARD_KEYS.has(key)) {
      domainPayload[key] = val;
    }
  }
  const canonical = JSON.stringify(sortCanonical(domainPayload));
  return createHash("sha256").update(canonical).digest("hex");
};
var baseColumns = () => ({
  id: {
    type: DataTypes.STRING(26),
    primaryKey: true,
    allowNull: false,
    defaultValue: () => ulid()
  },
  created_on: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  modified_on: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  deleted: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  checksum: {
    type: DataTypes.STRING(64),
    allowNull: false,
    defaultValue: ""
  }
});
var baseModelOptions = (sequelize, tableName) => ({
  sequelize,
  tableName,
  timestamps: true,
  createdAt: "created_on",
  updatedAt: "modified_on",
  defaultScope: {
    where: { deleted: false }
  },
  scopes: {
    withDeleted: {}
  },
  hooks: {
    beforeValidate: (instance) => {
      if (!instance.getDataValue("id")) {
        instance.setDataValue("id", ulid());
      }
      const raw = instance.get({ plain: true });
      instance.setDataValue("checksum", computeChecksum(raw));
    }
  }
});

// apps/core/middlewares/index.ts
import { cors } from "hono/cors";
import { logger } from "hono/logger";
var allowedOrigins = CONFIG.corsOrigin.split(",").map((o) => o.trim()).filter(Boolean);
var coreMiddlewares = () => [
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
      "Authorization"
    ],
    exposeHeaders: ["Content-Length"],
    maxAge: 600
  })
];

// apps/modules/agent/constant.ts
import { z } from "zod";
var AgentMessageSchema = z.object({
  role: z.enum(["user", "assistant", "system"]),
  content: z.string().min(1, "Message content is required")
});
var AgentChatSchema = z.object({
  messages: z.array(AgentMessageSchema).min(1, "At least one message is required"),
  domainSlug: z.string().trim().min(1).optional()
});

// apps/modules/agent/service.ts
import { createOpenAI } from "@ai-sdk/openai";
import { stepCountIs, streamText, tool } from "ai";
import { and, desc, eq, inArray, sql as sql3 } from "drizzle-orm";
import { z as z2 } from "zod";
var BASE_SYSTEM_PROMPT = [
  "You are RayeeArc, a focused personal knowledge & execution assistant.",
  "Use the available tools to inspect active items, check inbox/parked items, inspect child sub-items via `getItemChildren`, traverse parent context trees, park new ideas without derailing current focus, and log progress.",
  "When the user asks about learning or work progress (e.g. 'sudah belajar apa saja?', 'udah sampai mana?'), check `metadata` (including `progressPercent`, `progressLogs`, `contentExcerpt`), `content`, `nextMicroStep`, and call `getItemChildren` for section items so you can report exact progress percentages, completed sub-pages, and recent notes.",
  "When the user asks about work progress or status and `getActiveItems` returns empty\u2014or when the user asks for a summary of ideas\u2014automatically call `getInboxAndParked` so you can give a complete picture across `active`, `inbox`, and `parked` items.",
  "Respond in clean, concise Markdown (use bullet lists and moderate bold formatting for readability), grounded strictly in the retrieved database records."
].join(" ");
var openai = createOpenAI({
  apiKey: AI_CONFIG.apiKey,
  baseURL: AI_CONFIG.baseURL
});
async function resolveDomainId(slug) {
  if (!slug) return void 0;
  const [domain] = await db.select({ id: domains.id }).from(domains).where(eq(domains.slug, slug)).limit(1);
  return domain?.id ?? null;
}
var AgentService = {
  chat: async ({ messages, domainSlug }) => {
    let systemPrompt = BASE_SYSTEM_PROMPT;
    if (domainSlug) {
      const [domain] = await db.select({
        name: domains.name,
        systemPromptHint: domains.systemPromptHint
      }).from(domains).where(eq(domains.slug, domainSlug)).limit(1);
      if (domain?.systemPromptHint) {
        systemPrompt = `${BASE_SYSTEM_PROMPT}

Domain (${domain.name}) context:
${domain.systemPromptHint}`;
      }
    }
    const result = streamText({
      model: openai(AI_CONFIG.model),
      system: systemPrompt,
      messages,
      stopWhen: stepCountIs(5),
      tools: {
        getActiveItems: tool({
          description: "Fetch active items from rayeearc.items, optionally filtered by domainSlug or item type.",
          inputSchema: z2.object({
            domainSlug: z2.string().trim().min(1).optional(),
            type: z2.enum(itemTypeEnum.enumValues).optional()
          }),
          execute: async ({ domainSlug: filterSlug, type }) => {
            const conditions = [eq(items.status, "active")];
            if (type) {
              conditions.push(eq(items.type, type));
            }
            const domainId = await resolveDomainId(filterSlug);
            if (domainId === null) return [];
            if (domainId) {
              conditions.push(eq(items.domainId, domainId));
            }
            return db.select({
              id: items.id,
              title: items.title,
              type: items.type,
              summary: items.summary,
              content: items.content,
              nextMicroStep: items.nextMicroStep,
              metadata: items.metadata,
              lastTouchedAt: items.lastTouchedAt
            }).from(items).where(and(...conditions)).orderBy(desc(items.lastTouchedAt));
          }
        }),
        getItemChildren: tool({
          description: "Fetch direct child items for a parent item (e.g., pages inside a tracked Notebook section) from rayeearc.items.",
          inputSchema: z2.object({
            parentId: z2.string().uuid()
          }),
          execute: async ({ parentId }) => {
            return db.select({
              id: items.id,
              title: items.title,
              type: items.type,
              status: items.status,
              content: items.content,
              nextMicroStep: items.nextMicroStep,
              metadata: items.metadata,
              lastTouchedAt: items.lastTouchedAt
            }).from(items).where(eq(items.parentId, parentId)).orderBy(desc(items.lastTouchedAt));
          }
        }),
        getInboxAndParked: tool({
          description: "Fetch items with status 'inbox' or 'parked' from rayeearc.items, optionally filtered by status, domainSlug, or item type.",
          inputSchema: z2.object({
            status: z2.enum(["inbox", "parked"]).optional(),
            domainSlug: z2.string().trim().min(1).optional(),
            type: z2.enum(itemTypeEnum.enumValues).optional()
          }),
          execute: async ({
            status: filterStatus,
            domainSlug: filterSlug,
            type
          }) => {
            const conditions = [
              filterStatus ? eq(items.status, filterStatus) : inArray(items.status, ["inbox", "parked"])
            ];
            if (type) {
              conditions.push(eq(items.type, type));
            }
            const domainId = await resolveDomainId(filterSlug);
            if (domainId === null) return [];
            if (domainId) {
              conditions.push(eq(items.domainId, domainId));
            }
            return db.select({
              id: items.id,
              title: items.title,
              type: items.type,
              status: items.status,
              summary: items.summary,
              nextMicroStep: items.nextMicroStep,
              lastTouchedAt: items.lastTouchedAt
            }).from(items).where(and(...conditions)).orderBy(desc(items.lastTouchedAt));
          }
        }),
        getItemContextTree: tool({
          description: "Retrieve an item and its recursive parent chain from rayeearc.items using a WITH RECURSIVE CTE.",
          inputSchema: z2.object({
            itemId: z2.string().uuid(),
            maxDepth: z2.number().int().min(1).max(20).optional()
          }),
          execute: async ({ itemId, maxDepth = 5 }) => {
            const queryResult = await db.execute(sql3`
                            WITH RECURSIVE context_chain AS (
                                SELECT
                                    id,
                                    domain_id AS "domainId",
                                    parent_id AS "parentId",
                                    title,
                                    summary,
                                    content,
                                    type,
                                    status,
                                    next_micro_step AS "nextMicroStep",
                                    last_touched_at AS "lastTouchedAt",
                                    0 AS depth
                                FROM rayeearc.items
                                WHERE id = ${itemId}::uuid

                                UNION ALL

                                SELECT
                                    p.id,
                                    p.domain_id AS "domainId",
                                    p.parent_id AS "parentId",
                                    p.title,
                                    p.summary,
                                    p.content,
                                    p.type,
                                    p.status,
                                    p.next_micro_step AS "nextMicroStep",
                                    p.last_touched_at AS "lastTouchedAt",
                                    c.depth + 1 AS depth
                                FROM rayeearc.items p
                                INNER JOIN context_chain c ON c."parentId" = p.id
                                WHERE c.depth < ${maxDepth}
                            )
                            SELECT * FROM context_chain
                            ORDER BY depth DESC
                        `);
            return queryResult.rows;
          }
        }),
        parkNewIdea: tool({
          description: "Save a new idea into rayeearc.items with status 'parked' and type 'idea'.",
          inputSchema: z2.object({
            title: z2.string().trim().min(1),
            content: z2.string().optional(),
            summary: z2.string().optional(),
            domainId: z2.string().uuid().optional(),
            parentId: z2.string().uuid().optional(),
            tags: z2.array(z2.string()).optional()
          }),
          execute: async (input) => {
            const [created] = await db.insert(items).values({
              title: input.title,
              content: input.content ?? null,
              summary: input.summary ?? null,
              domainId: input.domainId ?? null,
              parentId: input.parentId ?? null,
              tags: input.tags ?? [],
              status: "parked",
              type: "idea"
            }).returning({
              id: items.id,
              title: items.title,
              status: items.status,
              type: items.type,
              createdAt: items.createdAt
            });
            return created;
          }
        }),
        logProgress: tool({
          description: "Append a progress log to rayeearc.item_logs (source: 'ai_agent') and update lastTouchedAt (and optionally nextMicroStep) on rayeearc.items.",
          inputSchema: z2.object({
            itemId: z2.string().uuid(),
            note: z2.string().trim().min(1),
            nextMicroStep: z2.string().trim().optional()
          }),
          execute: async ({ itemId, note, nextMicroStep }) => {
            const now = /* @__PURE__ */ new Date();
            const [updatedItem] = await db.update(items).set({
              lastTouchedAt: now,
              updatedAt: now,
              ...nextMicroStep !== void 0 ? { nextMicroStep } : {}
            }).where(eq(items.id, itemId)).returning({
              id: items.id,
              title: items.title,
              nextMicroStep: items.nextMicroStep,
              lastTouchedAt: items.lastTouchedAt
            });
            if (!updatedItem) {
              return { ok: false, error: `Item ${itemId} not found` };
            }
            const [logEntry] = await db.insert(itemLogs).values({
              itemId,
              action: "progress_logged",
              source: "ai_agent",
              note,
              payload: nextMicroStep ? { nextMicroStep } : {}
            }).returning({
              id: itemLogs.id,
              itemId: itemLogs.itemId,
              source: itemLogs.source,
              note: itemLogs.note,
              createdAt: itemLogs.createdAt
            });
            return {
              ok: true,
              item: updatedItem,
              log: logEntry
            };
          }
        })
      }
    });
    return result.toUIMessageStreamResponse();
  }
};

// apps/modules/agent/handler.ts
var chatWithAgent = async (c) => {
  try {
    let rawBody;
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

// apps/modules/agent/routes.ts
var agentRoutes = defineModuleRoutes("/agent", (r) => {
  r.post("/chat", chatWithAgent);
});

// apps/modules/glow-calendar/constant.ts
import { z as z3 } from "zod";
var GLOW_CALENDAR_PREFIX = "/glow/calendar";
var CreateCalendarEventSchema = z3.object({
  event_date: z3.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z3.string().min(1).max(255),
  color: z3.string().max(16).optional()
});
var UpdateCalendarEventSchema = z3.object({
  event_date: z3.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  title: z3.string().min(1).max(255).optional(),
  color: z3.string().max(16).nullable().optional()
});
var IdParamSchema = z3.object({
  id: z3.string().min(1).max(26)
});

// apps/shared/crud.ts
var updateRecordById = async (model, id, patch, label) => {
  const row = await model.findByPk(id);
  if (!row) throw new NotFoundError(`${label} not found`);
  await row.update(patch);
  return row.get({ plain: true });
};
var softDeleteRecordById = async (model, id, label) => {
  const row = await model.findByPk(id);
  if (!row) throw new NotFoundError(`${label} not found`);
  await row.update({ deleted: true });
  return { id, deleted: true };
};

// apps/modules/glow-calendar/model.ts
import { DataTypes as DataTypes2, Model as Model2 } from "sequelize";
var GlowCalendarEventModel = class extends Model2 {
};
GlowCalendarEventModel.init(
  {
    ...baseColumns(),
    event_date: { type: DataTypes2.DATEONLY, allowNull: false },
    title: { type: DataTypes2.STRING(255), allowNull: false },
    color: { type: DataTypes2.STRING(16), allowNull: true }
  },
  baseModelOptions(SequelizeConnection.main, "glow_calendar_events")
);

// apps/modules/glow-calendar/service.ts
var GlowCalendarService = {
  list: async () => {
    const rows = await GlowCalendarEventModel.findAll({
      order: [["event_date", "ASC"], ["created_on", "ASC"]]
    });
    return rows.map((r) => r.get({ plain: true }));
  },
  create: async (body) => {
    const row = await GlowCalendarEventModel.create({
      event_date: body.event_date,
      title: body.title,
      color: body.color ?? null
    });
    return row.get({ plain: true });
  },
  update: (id, patch) => updateRecordById(GlowCalendarEventModel, id, patch, "Calendar event"),
  remove: (id) => softDeleteRecordById(GlowCalendarEventModel, id, "Calendar event")
};

// apps/modules/glow-calendar/handler.ts
var listCalendarEvents = defineEndpoint({
  run: () => GlowCalendarService.list()
});
var createCalendarEvent = defineEndpoint({
  body: CreateCalendarEventSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowCalendarService.create(body)
});
var updateCalendarEvent = defineEndpoint({
  params: IdParamSchema,
  body: UpdateCalendarEventSchema,
  run: ({ params, body }) => GlowCalendarService.update(params.id, body)
});
var deleteCalendarEvent = defineEndpoint({
  params: IdParamSchema,
  run: ({ params }) => GlowCalendarService.remove(params.id)
});

// apps/modules/glow-calendar/routes.ts
var glowCalendarRoutes = defineModuleRoutes(GLOW_CALENDAR_PREFIX, (r) => {
  r.get("/events", listCalendarEvents);
  r.post("/events", createCalendarEvent);
  r.patch("/events/:id", updateCalendarEvent);
  r.delete("/events/:id", deleteCalendarEvent);
});

// apps/modules/glow-fitness/constant.ts
import { z as z4 } from "zod";
var GLOW_FITNESS_PREFIX = "/glow/fitness";
var CreateWorkoutSchema = z4.object({
  workout_date: z4.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  activity: z4.string().min(1).max(255),
  time: z4.string().min(1).max(16),
  length_min: z4.number().int().min(1).max(600),
  note: z4.string().optional()
});
var UpdateWorkoutSchema = z4.object({
  activity: z4.string().min(1).max(255).optional(),
  time: z4.string().min(1).max(16).optional(),
  length_min: z4.number().int().min(1).max(600).optional(),
  note: z4.string().nullable().optional(),
  done: z4.boolean().optional()
});
var IdParamSchema2 = z4.object({
  id: z4.string().min(1).max(26)
});

// apps/modules/glow-fitness/model.ts
import { DataTypes as DataTypes3, Model as Model3 } from "sequelize";
var GlowFitnessWorkoutModel = class extends Model3 {
};
GlowFitnessWorkoutModel.init(
  {
    ...baseColumns(),
    workout_date: { type: DataTypes3.DATEONLY, allowNull: false },
    activity: { type: DataTypes3.STRING(255), allowNull: false },
    time: { type: DataTypes3.STRING(16), allowNull: false },
    length_min: { type: DataTypes3.INTEGER, allowNull: false, defaultValue: 30 },
    note: { type: DataTypes3.TEXT, allowNull: true },
    done: { type: DataTypes3.BOOLEAN, allowNull: false, defaultValue: false }
  },
  baseModelOptions(SequelizeConnection.main, "glow_fitness_workouts")
);

// apps/modules/glow-fitness/service.ts
var GlowFitnessService = {
  list: async () => {
    const rows = await GlowFitnessWorkoutModel.findAll({
      order: [["workout_date", "DESC"], ["created_on", "ASC"]]
    });
    return rows.map((r) => r.get({ plain: true }));
  },
  create: async (body) => {
    const row = await GlowFitnessWorkoutModel.create({
      workout_date: body.workout_date,
      activity: body.activity,
      time: body.time,
      length_min: body.length_min,
      note: body.note ?? null,
      done: false
    });
    return row.get({ plain: true });
  },
  update: (id, patch) => updateRecordById(GlowFitnessWorkoutModel, id, patch, "Workout"),
  remove: (id) => softDeleteRecordById(GlowFitnessWorkoutModel, id, "Workout")
};

// apps/modules/glow-fitness/handler.ts
var listWorkouts = defineEndpoint({
  run: () => GlowFitnessService.list()
});
var createWorkout = defineEndpoint({
  body: CreateWorkoutSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowFitnessService.create(body)
});
var updateWorkout = defineEndpoint({
  params: IdParamSchema2,
  body: UpdateWorkoutSchema,
  run: ({ params, body }) => GlowFitnessService.update(params.id, body)
});
var deleteWorkout = defineEndpoint({
  params: IdParamSchema2,
  run: ({ params }) => GlowFitnessService.remove(params.id)
});

// apps/modules/glow-fitness/routes.ts
var glowFitnessRoutes = defineModuleRoutes(GLOW_FITNESS_PREFIX, (r) => {
  r.get("/workouts", listWorkouts);
  r.post("/workouts", createWorkout);
  r.patch("/workouts/:id", updateWorkout);
  r.delete("/workouts/:id", deleteWorkout);
});

// apps/modules/glow-groceries/constant.ts
import { z as z5 } from "zod";
var GLOW_GROCERIES_PREFIX = "/glow/groceries";
var CreateGroceryListSchema = z5.object({
  title: z5.string().min(1).max(255),
  subtitle: z5.string().max(255).optional()
});
var CreateGroceryItemSchema = z5.object({
  list_id: z5.string().min(1).max(26),
  name: z5.string().min(1).max(255),
  qty: z5.string().max(64).optional()
});
var UpdateGroceryItemSchema = z5.object({
  name: z5.string().min(1).max(255).optional(),
  qty: z5.string().max(64).nullable().optional(),
  done: z5.boolean().optional()
});
var UpsertMealPlanSchema = z5.object({
  plan_date: z5.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  first_meal: z5.string().nullable().optional(),
  lunch: z5.string().nullable().optional(),
  dinner: z5.string().nullable().optional(),
  extras: z5.array(z5.string()).optional()
});
var IdParamSchema3 = z5.object({
  id: z5.string().min(1).max(26)
});

// apps/modules/glow-groceries/model.ts
import { DataTypes as DataTypes4, Model as Model4 } from "sequelize";
var GlowGroceryListModel = class extends Model4 {
};
GlowGroceryListModel.init(
  {
    ...baseColumns(),
    title: { type: DataTypes4.STRING(255), allowNull: false },
    subtitle: { type: DataTypes4.STRING(255), allowNull: true },
    sort_order: { type: DataTypes4.INTEGER, allowNull: false, defaultValue: 0 }
  },
  baseModelOptions(SequelizeConnection.main, "glow_grocery_lists")
);
var GlowGroceryItemModel = class extends Model4 {
};
GlowGroceryItemModel.init(
  {
    ...baseColumns(),
    list_id: { type: DataTypes4.STRING(26), allowNull: false },
    name: { type: DataTypes4.STRING(255), allowNull: false },
    qty: { type: DataTypes4.STRING(64), allowNull: true },
    done: { type: DataTypes4.BOOLEAN, allowNull: false, defaultValue: false },
    sort_order: { type: DataTypes4.INTEGER, allowNull: false, defaultValue: 0 }
  },
  baseModelOptions(SequelizeConnection.main, "glow_grocery_items")
);
var GlowMealPlanModel = class extends Model4 {
};
GlowMealPlanModel.init(
  {
    ...baseColumns(),
    plan_date: { type: DataTypes4.DATEONLY, allowNull: false },
    first_meal: { type: DataTypes4.TEXT, allowNull: true },
    lunch: { type: DataTypes4.TEXT, allowNull: true },
    dinner: { type: DataTypes4.TEXT, allowNull: true },
    extras: { type: DataTypes4.JSONB, allowNull: false, defaultValue: [] }
  },
  baseModelOptions(SequelizeConnection.main, "glow_meal_plans")
);
GlowGroceryListModel.hasMany(GlowGroceryItemModel, {
  foreignKey: "list_id",
  as: "items"
});
GlowGroceryItemModel.belongsTo(GlowGroceryListModel, {
  foreignKey: "list_id",
  as: "list"
});

// apps/modules/glow-groceries/service.ts
var GlowGroceriesService = {
  listAll: async () => {
    const [lists, meals] = await Promise.all([
      GlowGroceryListModel.findAll({
        include: [{ model: GlowGroceryItemModel, as: "items", required: false }],
        order: [
          ["sort_order", "ASC"],
          ["created_on", "ASC"],
          [{ model: GlowGroceryItemModel, as: "items" }, "sort_order", "ASC"],
          [{ model: GlowGroceryItemModel, as: "items" }, "created_on", "ASC"]
        ]
      }),
      GlowMealPlanModel.findAll({ order: [["plan_date", "ASC"]] })
    ]);
    return {
      lists: lists.map((l) => l.get({ plain: true })),
      meals: meals.map((m) => m.get({ plain: true }))
    };
  },
  createList: async (body) => {
    const row = await GlowGroceryListModel.create({
      title: body.title,
      subtitle: body.subtitle ?? null
    });
    return { ...row.get({ plain: true }), items: [] };
  },
  deleteList: (id) => softDeleteRecordById(GlowGroceryListModel, id, "Grocery list"),
  createItem: async (body) => {
    const list = await GlowGroceryListModel.findByPk(body.list_id);
    if (!list) throw new NotFoundError("Grocery list not found");
    const row = await GlowGroceryItemModel.create({
      list_id: body.list_id,
      name: body.name,
      qty: body.qty ?? null,
      done: false
    });
    return row.get({ plain: true });
  },
  updateItem: (id, patch) => updateRecordById(GlowGroceryItemModel, id, patch, "Grocery item"),
  deleteItem: (id) => softDeleteRecordById(GlowGroceryItemModel, id, "Grocery item"),
  upsertMealPlan: async (body) => {
    let row = await GlowMealPlanModel.findOne({ where: { plan_date: body.plan_date } });
    if (!row) {
      row = await GlowMealPlanModel.create({
        plan_date: body.plan_date,
        first_meal: body.first_meal ?? null,
        lunch: body.lunch ?? null,
        dinner: body.dinner ?? null,
        extras: body.extras ?? []
      });
    } else {
      await row.update(body);
    }
    return row.get({ plain: true });
  }
};

// apps/modules/glow-groceries/handler.ts
var listGroceries = defineEndpoint({
  run: () => GlowGroceriesService.listAll()
});
var createGroceryList = defineEndpoint({
  body: CreateGroceryListSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowGroceriesService.createList(body)
});
var deleteGroceryList = defineEndpoint({
  params: IdParamSchema3,
  run: ({ params }) => GlowGroceriesService.deleteList(params.id)
});
var createGroceryItem = defineEndpoint({
  body: CreateGroceryItemSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowGroceriesService.createItem(body)
});
var updateGroceryItem = defineEndpoint({
  params: IdParamSchema3,
  body: UpdateGroceryItemSchema,
  run: ({ params, body }) => GlowGroceriesService.updateItem(params.id, body)
});
var deleteGroceryItem = defineEndpoint({
  params: IdParamSchema3,
  run: ({ params }) => GlowGroceriesService.deleteItem(params.id)
});
var upsertMealPlan = defineEndpoint({
  body: UpsertMealPlanSchema,
  run: ({ body }) => GlowGroceriesService.upsertMealPlan(body)
});

// apps/modules/glow-groceries/routes.ts
var glowGroceriesRoutes = defineModuleRoutes(GLOW_GROCERIES_PREFIX, (r) => {
  r.get("/", listGroceries);
  r.post("/lists", createGroceryList);
  r.delete("/lists/:id", deleteGroceryList);
  r.post("/items", createGroceryItem);
  r.patch("/items/:id", updateGroceryItem);
  r.delete("/items/:id", deleteGroceryItem);
  r.put("/meals", upsertMealPlan);
});

// apps/modules/glow-money/constant.ts
import { z as z6 } from "zod";
var GLOW_MONEY_PREFIX = "/glow/money";
var MONEY_CATEGORIES = [
  "groceries",
  "rent",
  "gas",
  "bills",
  "loans",
  "fun",
  "clothes",
  "other"
];
var CreateExpenseSchema = z6.object({
  amount: z6.number().positive(),
  note: z6.string().optional(),
  expense_date: z6.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  category: z6.enum(MONEY_CATEGORIES)
});
var CreateBillSchema = z6.object({
  title: z6.string().min(1).max(255),
  amount: z6.number().positive(),
  category: z6.enum(MONEY_CATEGORIES),
  due_date: z6.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});
var UpdateBillSchema = z6.object({
  title: z6.string().min(1).max(255).optional(),
  amount: z6.number().positive().optional(),
  is_paid: z6.boolean().optional()
});
var CreateIncomeSchema = z6.object({
  source: z6.string().min(1).max(255),
  amount: z6.number().positive(),
  income_date: z6.string().regex(/^\d{4}-\d{2}-\d{2}$/)
});
var IdParamSchema4 = z6.object({
  id: z6.string().min(1).max(26)
});

// apps/modules/glow-money/model.ts
import { DataTypes as DataTypes5, Model as Model5 } from "sequelize";
var GlowMoneyExpenseModel = class extends Model5 {
};
GlowMoneyExpenseModel.init(
  {
    ...baseColumns(),
    amount: { type: DataTypes5.DECIMAL(14, 2), allowNull: false },
    note: { type: DataTypes5.TEXT, allowNull: true },
    expense_date: { type: DataTypes5.DATEONLY, allowNull: false },
    category: { type: DataTypes5.STRING(24), allowNull: false }
  },
  baseModelOptions(SequelizeConnection.main, "glow_money_expenses")
);
var GlowMoneyBillModel = class extends Model5 {
};
GlowMoneyBillModel.init(
  {
    ...baseColumns(),
    title: { type: DataTypes5.STRING(255), allowNull: false },
    amount: { type: DataTypes5.DECIMAL(14, 2), allowNull: false },
    category: { type: DataTypes5.STRING(24), allowNull: false },
    due_date: { type: DataTypes5.DATEONLY, allowNull: false },
    is_paid: { type: DataTypes5.BOOLEAN, allowNull: false, defaultValue: false }
  },
  baseModelOptions(SequelizeConnection.main, "glow_money_bills")
);
var GlowMoneyIncomeModel = class extends Model5 {
};
GlowMoneyIncomeModel.init(
  {
    ...baseColumns(),
    source: { type: DataTypes5.STRING(255), allowNull: false },
    amount: { type: DataTypes5.DECIMAL(14, 2), allowNull: false },
    income_date: { type: DataTypes5.DATEONLY, allowNull: false }
  },
  baseModelOptions(SequelizeConnection.main, "glow_money_incomes")
);

// apps/modules/glow-money/service.ts
var GlowMoneyService = {
  summary: async () => {
    const [expenses, bills, incomes] = await Promise.all([
      GlowMoneyExpenseModel.findAll({ order: [["expense_date", "DESC"], ["created_on", "DESC"]] }),
      GlowMoneyBillModel.findAll({ order: [["due_date", "ASC"], ["created_on", "ASC"]] }),
      GlowMoneyIncomeModel.findAll({ order: [["income_date", "DESC"], ["created_on", "DESC"]] })
    ]);
    return {
      expenses: expenses.map((r) => r.get({ plain: true })),
      bills: bills.map((r) => r.get({ plain: true })),
      incomes: incomes.map((r) => r.get({ plain: true }))
    };
  },
  createExpense: async (body) => {
    const row = await GlowMoneyExpenseModel.create({
      amount: body.amount,
      note: body.note ?? null,
      expense_date: body.expense_date,
      category: body.category
    });
    return row.get({ plain: true });
  },
  deleteExpense: (id) => softDeleteRecordById(GlowMoneyExpenseModel, id, "Expense"),
  createBill: async (body) => {
    const row = await GlowMoneyBillModel.create({
      title: body.title,
      amount: body.amount,
      category: body.category,
      due_date: body.due_date,
      is_paid: false
    });
    return row.get({ plain: true });
  },
  updateBill: (id, patch) => updateRecordById(GlowMoneyBillModel, id, patch, "Bill"),
  deleteBill: (id) => softDeleteRecordById(GlowMoneyBillModel, id, "Bill"),
  createIncome: async (body) => {
    const row = await GlowMoneyIncomeModel.create({
      source: body.source,
      amount: body.amount,
      income_date: body.income_date
    });
    return row.get({ plain: true });
  },
  deleteIncome: (id) => softDeleteRecordById(GlowMoneyIncomeModel, id, "Income")
};

// apps/modules/glow-money/handler.ts
var getMoneySummary = defineEndpoint({
  run: () => GlowMoneyService.summary()
});
var createExpense = defineEndpoint({
  body: CreateExpenseSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowMoneyService.createExpense(body)
});
var deleteExpense = defineEndpoint({
  params: IdParamSchema4,
  run: ({ params }) => GlowMoneyService.deleteExpense(params.id)
});
var createBill = defineEndpoint({
  body: CreateBillSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowMoneyService.createBill(body)
});
var updateBill = defineEndpoint({
  params: IdParamSchema4,
  body: UpdateBillSchema,
  run: ({ params, body }) => GlowMoneyService.updateBill(params.id, body)
});
var deleteBill = defineEndpoint({
  params: IdParamSchema4,
  run: ({ params }) => GlowMoneyService.deleteBill(params.id)
});
var createIncome = defineEndpoint({
  body: CreateIncomeSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowMoneyService.createIncome(body)
});
var deleteIncome = defineEndpoint({
  params: IdParamSchema4,
  run: ({ params }) => GlowMoneyService.deleteIncome(params.id)
});

// apps/modules/glow-money/routes.ts
var glowMoneyRoutes = defineModuleRoutes(GLOW_MONEY_PREFIX, (r) => {
  r.get("/summary", getMoneySummary);
  r.post("/expenses", createExpense);
  r.delete("/expenses/:id", deleteExpense);
  r.post("/bills", createBill);
  r.patch("/bills/:id", updateBill);
  r.delete("/bills/:id", deleteBill);
  r.post("/incomes", createIncome);
  r.delete("/incomes/:id", deleteIncome);
});

// apps/modules/glow-notebook/constant.ts
import { z as z7 } from "zod";
var GLOW_NOTEBOOK_PREFIX = "/glow/notebook";
var CreateNotebookPageSchema = z7.object({
  category: z7.string().trim().min(1).max(64).default("General"),
  title: z7.string().min(1).max(255).default("Untitled"),
  content: z7.string().default(""),
  sortOrder: z7.number().int().min(0).optional()
});
var UpdateNotebookPageSchema = z7.object({
  category: z7.string().trim().min(1).max(64).optional(),
  title: z7.string().min(1).max(255).optional(),
  content: z7.string().optional(),
  sortOrder: z7.number().int().min(0).optional()
});
var ReorderNotebookPagesSchema = z7.object({
  orderedIds: z7.array(z7.string().min(1).max(26)).min(1)
});
var IdParamSchema5 = z7.object({
  id: z7.string().min(1).max(26)
});

// apps/modules/glow-notebook/model.ts
import { DataTypes as DataTypes6, Model as Model6 } from "sequelize";
var GlowNotebookPageModel = class extends Model6 {
};
GlowNotebookPageModel.init(
  {
    ...baseColumns(),
    category: { type: DataTypes6.STRING(64), allowNull: false, defaultValue: "General" },
    title: { type: DataTypes6.STRING(255), allowNull: false },
    content: { type: DataTypes6.TEXT, allowNull: false, defaultValue: "" },
    sortOrder: {
      type: DataTypes6.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: "sort_order"
    }
  },
  baseModelOptions(SequelizeConnection.main, "glow_notebook_pages")
);

// apps/modules/glow-notebook/service.ts
var GlowNotebookService = {
  list: async () => {
    const rows = await GlowNotebookPageModel.findAll({
      order: [
        ["sortOrder", "ASC"],
        ["modified_on", "DESC"]
      ]
    });
    return rows.map((r) => r.get({ plain: true }));
  },
  create: async (body) => {
    const row = await GlowNotebookPageModel.create({
      category: body.category || "General",
      title: body.title,
      content: body.content,
      sortOrder: body.sortOrder ?? 0
    });
    return row.get({ plain: true });
  },
  update: (id, patch) => updateRecordById(GlowNotebookPageModel, id, patch, "Notebook page"),
  reorder: async (orderedIds) => {
    await Promise.all(
      orderedIds.map(
        (id, index2) => GlowNotebookPageModel.update(
          { sortOrder: index2 },
          { where: { id } }
        )
      )
    );
    return { reordered: orderedIds.length };
  },
  remove: (id) => softDeleteRecordById(GlowNotebookPageModel, id, "Notebook page")
};

// apps/modules/glow-notebook/handler.ts
var listNotebookPages = defineEndpoint({
  run: () => GlowNotebookService.list()
});
var createNotebookPage = defineEndpoint({
  body: CreateNotebookPageSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowNotebookService.create(body)
});
var updateNotebookPage = defineEndpoint({
  params: IdParamSchema5,
  body: UpdateNotebookPageSchema,
  run: ({ params, body }) => GlowNotebookService.update(params.id, body)
});
var reorderNotebookPages = defineEndpoint({
  body: ReorderNotebookPagesSchema,
  run: ({ body }) => GlowNotebookService.reorder(body.orderedIds)
});
var deleteNotebookPage = defineEndpoint({
  params: IdParamSchema5,
  run: ({ params }) => GlowNotebookService.remove(params.id)
});

// apps/modules/glow-notebook/routes.ts
var glowNotebookRoutes = defineModuleRoutes(GLOW_NOTEBOOK_PREFIX, (r) => {
  r.get("/pages", listNotebookPages);
  r.post("/pages", createNotebookPage);
  r.patch("/pages/reorder", reorderNotebookPages);
  r.patch("/pages/:id", updateNotebookPage);
  r.delete("/pages/:id", deleteNotebookPage);
});

// apps/modules/glow-self-care/constant.ts
import { z as z8 } from "zod";
var GLOW_SELF_CARE_PREFIX = "/glow/self-care";
var CreateRoutineSchema = z8.object({
  title: z8.string().min(1).max(255)
});
var CreateStepSchema = z8.object({
  routine_id: z8.string().min(1).max(26),
  title: z8.string().min(1).max(255),
  note: z8.string().optional(),
  to_buy: z8.boolean().optional()
});
var UpdateStepSchema = z8.object({
  title: z8.string().min(1).max(255).optional(),
  note: z8.string().nullable().optional(),
  to_buy: z8.boolean().optional(),
  done_on: z8.array(z8.string()).optional()
});
var IdParamSchema6 = z8.object({
  id: z8.string().min(1).max(26)
});

// apps/modules/glow-self-care/model.ts
import { DataTypes as DataTypes7, Model as Model7 } from "sequelize";
var GlowSelfCareRoutineModel = class extends Model7 {
};
GlowSelfCareRoutineModel.init(
  {
    ...baseColumns(),
    title: { type: DataTypes7.STRING(255), allowNull: false },
    sort_order: { type: DataTypes7.INTEGER, allowNull: false, defaultValue: 0 }
  },
  baseModelOptions(SequelizeConnection.main, "glow_self_care_routines")
);
var GlowSelfCareStepModel = class extends Model7 {
};
GlowSelfCareStepModel.init(
  {
    ...baseColumns(),
    routine_id: { type: DataTypes7.STRING(26), allowNull: false },
    title: { type: DataTypes7.STRING(255), allowNull: false },
    note: { type: DataTypes7.TEXT, allowNull: true },
    to_buy: { type: DataTypes7.BOOLEAN, allowNull: false, defaultValue: false },
    done_on: { type: DataTypes7.JSONB, allowNull: false, defaultValue: [] },
    sort_order: { type: DataTypes7.INTEGER, allowNull: false, defaultValue: 0 }
  },
  baseModelOptions(SequelizeConnection.main, "glow_self_care_steps")
);
GlowSelfCareRoutineModel.hasMany(GlowSelfCareStepModel, {
  foreignKey: "routine_id",
  as: "steps"
});
GlowSelfCareStepModel.belongsTo(GlowSelfCareRoutineModel, {
  foreignKey: "routine_id",
  as: "routine"
});

// apps/modules/glow-self-care/service.ts
var GlowSelfCareService = {
  listRoutines: async () => {
    const rows = await GlowSelfCareRoutineModel.findAll({
      include: [{ model: GlowSelfCareStepModel, as: "steps", required: false }],
      order: [
        ["sort_order", "ASC"],
        ["created_on", "ASC"],
        [{ model: GlowSelfCareStepModel, as: "steps" }, "sort_order", "ASC"],
        [{ model: GlowSelfCareStepModel, as: "steps" }, "created_on", "ASC"]
      ]
    });
    return rows.map((r) => r.get({ plain: true }));
  },
  createRoutine: async (body) => {
    const row = await GlowSelfCareRoutineModel.create({ title: body.title });
    return { ...row.get({ plain: true }), steps: [] };
  },
  deleteRoutine: (id) => softDeleteRecordById(GlowSelfCareRoutineModel, id, "Self-care routine"),
  createStep: async (body) => {
    const routine = await GlowSelfCareRoutineModel.findByPk(body.routine_id);
    if (!routine) throw new NotFoundError("Self-care routine not found");
    const row = await GlowSelfCareStepModel.create({
      routine_id: body.routine_id,
      title: body.title,
      note: body.note ?? null,
      to_buy: body.to_buy ?? false,
      done_on: []
    });
    return row.get({ plain: true });
  },
  updateStep: (id, patch) => updateRecordById(GlowSelfCareStepModel, id, patch, "Self-care step"),
  deleteStep: (id) => softDeleteRecordById(GlowSelfCareStepModel, id, "Self-care step")
};

// apps/modules/glow-self-care/handler.ts
var listSelfCareRoutines = defineEndpoint({
  run: () => GlowSelfCareService.listRoutines()
});
var createSelfCareRoutine = defineEndpoint({
  body: CreateRoutineSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowSelfCareService.createRoutine(body)
});
var deleteSelfCareRoutine = defineEndpoint({
  params: IdParamSchema6,
  run: ({ params }) => GlowSelfCareService.deleteRoutine(params.id)
});
var createSelfCareStep = defineEndpoint({
  body: CreateStepSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowSelfCareService.createStep(body)
});
var updateSelfCareStep = defineEndpoint({
  params: IdParamSchema6,
  body: UpdateStepSchema,
  run: ({ params, body }) => GlowSelfCareService.updateStep(params.id, body)
});
var deleteSelfCareStep = defineEndpoint({
  params: IdParamSchema6,
  run: ({ params }) => GlowSelfCareService.deleteStep(params.id)
});

// apps/modules/glow-self-care/routes.ts
var glowSelfCareRoutes = defineModuleRoutes(GLOW_SELF_CARE_PREFIX, (r) => {
  r.get("/routines", listSelfCareRoutines);
  r.post("/routines", createSelfCareRoutine);
  r.delete("/routines/:id", deleteSelfCareRoutine);
  r.post("/steps", createSelfCareStep);
  r.patch("/steps/:id", updateSelfCareStep);
  r.delete("/steps/:id", deleteSelfCareStep);
});

// apps/modules/glow-today/constant.ts
import { z as z9 } from "zod";
var GLOW_TODAY_PREFIX = "/glow";
var GLOW_TABS = [
  { id: "today", label: "Today" },
  { id: "work", label: "Work" },
  { id: "calendar", label: "Calendar" },
  { id: "groceries", label: "Groceries" },
  { id: "self-care", label: "Self-care" },
  { id: "fitness", label: "Fitness" },
  { id: "notebook", label: "Notebook" },
  { id: "money", label: "Money" },
  { id: "brain", label: "Brain" }
];
var MOOD_OPTIONS = ["Heavy", "Low", "Okay", "Good", "Bright"];
var WEEK_DAYS = [
  { id: "mon", dayShort: "Mon", dayNum: 30, progress: 85, dayName: "Monday", subtitle: "Nov 30 \xB7 Deep work day" },
  { id: "tue", dayShort: "Tue", dayNum: 1, progress: 92, dayName: "Tuesday", subtitle: "Dec 1 \xB7 Studio day" },
  { id: "wed", dayShort: "Wed", dayNum: 2, progress: 78, dayName: "Wednesday", subtitle: "Dec 2 \xB7 Midweek reset" },
  { id: "thu", dayShort: "Thu", dayNum: 3, progress: 65, dayName: "Thursday", subtitle: "Dec 3 \xB7 Build day" },
  { id: "fri", dayShort: "Fri", dayNum: 4, progress: 88, dayName: "Friday", subtitle: "Dec 4 \xB7 Wrap-up day" },
  { id: "sat", dayShort: "Sat", dayNum: 5, progress: 80, dayName: "Saturday", subtitle: "Dec 5 \xB7 Home day" },
  { id: "sun", dayShort: "Sun", dayNum: 6, progress: 45, dayName: "Sunday", subtitle: "Dec 6 \xB7 Rest & plan" }
];
var UpdatePreferenceSchema = z9.object({
  locale: z9.enum(["EN", "ID"]).optional(),
  is_dark: z9.boolean().optional(),
  water_goal: z9.number().int().min(1).max(30).optional(),
  fitness_goal: z9.number().int().min(1).max(14).optional(),
  selected_day_id: z9.string().min(1).max(8).optional()
});
var UpsertDailyLogSchema = z9.object({
  log_date: z9.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  water_glasses: z9.number().int().min(0).max(30).optional(),
  mood: z9.enum(MOOD_OPTIONS).optional(),
  energy: z9.number().int().min(1).max(5).optional(),
  self_care_day_tag: z9.string().max(64).nullable().optional()
});
var CreateScheduleSchema = z9.object({
  log_date: z9.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  time: z9.string().min(1).max(16),
  title: z9.string().min(1).max(255),
  subtitle: z9.string().max(255).optional()
});
var UpdateScheduleSchema = z9.object({
  time: z9.string().min(1).max(16).optional(),
  title: z9.string().min(1).max(255).optional(),
  subtitle: z9.string().max(255).nullable().optional(),
  done: z9.boolean().optional()
});
var CreateTrackerSchema = z9.object({
  log_date: z9.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  title: z9.string().min(1).max(255),
  subtitle: z9.string().max(255).optional()
});
var UpdateTrackerSchema = z9.object({
  title: z9.string().min(1).max(255).optional(),
  subtitle: z9.string().max(255).nullable().optional(),
  done: z9.boolean().optional()
});
var CreateHabitSchema = z9.object({
  title: z9.string().min(1).max(255)
});
var UpdateHabitSchema = z9.object({
  title: z9.string().min(1).max(255).optional(),
  done: z9.boolean().optional(),
  week_dots: z9.array(z9.boolean()).length(7).optional()
});
var CreateReminderSchema = z9.object({
  title: z9.string().min(1).max(255)
});
var UpdateReminderSchema = z9.object({
  title: z9.string().min(1).max(255).optional(),
  done: z9.boolean().optional()
});
var IdParamSchema7 = z9.object({
  id: z9.string().min(1).max(26)
});

// apps/modules/glow-today/model.ts
import { DataTypes as DataTypes8, Model as Model8 } from "sequelize";
var GlowPreferenceModel = class extends Model8 {
};
GlowPreferenceModel.init(
  {
    ...baseColumns(),
    profile_key: { type: DataTypes8.STRING(32), allowNull: false, defaultValue: "default" },
    locale: { type: DataTypes8.STRING(4), allowNull: false, defaultValue: "EN" },
    is_dark: { type: DataTypes8.BOOLEAN, allowNull: false, defaultValue: false },
    water_goal: { type: DataTypes8.SMALLINT, allowNull: false, defaultValue: 8 },
    fitness_goal: { type: DataTypes8.SMALLINT, allowNull: false, defaultValue: 4 },
    selected_day_id: { type: DataTypes8.STRING(8), allowNull: false, defaultValue: "sat" }
  },
  baseModelOptions(SequelizeConnection.main, "glow_preferences")
);
var GlowDailyLogModel = class extends Model8 {
};
GlowDailyLogModel.init(
  {
    ...baseColumns(),
    log_date: { type: DataTypes8.DATEONLY, allowNull: false },
    water_glasses: { type: DataTypes8.SMALLINT, allowNull: false, defaultValue: 0 },
    mood: { type: DataTypes8.STRING(16), allowNull: false, defaultValue: "Okay" },
    energy: { type: DataTypes8.SMALLINT, allowNull: false, defaultValue: 3 },
    self_care_day_tag: { type: DataTypes8.STRING(64), allowNull: true }
  },
  baseModelOptions(SequelizeConnection.main, "glow_daily_logs")
);
var GlowScheduleModel = class extends Model8 {
};
GlowScheduleModel.init(
  {
    ...baseColumns(),
    log_date: { type: DataTypes8.DATEONLY, allowNull: false },
    time: { type: DataTypes8.STRING(16), allowNull: false },
    title: { type: DataTypes8.STRING(255), allowNull: false },
    subtitle: { type: DataTypes8.STRING(255), allowNull: true },
    done: { type: DataTypes8.BOOLEAN, allowNull: false, defaultValue: false },
    sort_order: { type: DataTypes8.INTEGER, allowNull: false, defaultValue: 0 }
  },
  baseModelOptions(SequelizeConnection.main, "glow_schedules")
);
var GlowTrackerModel = class extends Model8 {
};
GlowTrackerModel.init(
  {
    ...baseColumns(),
    log_date: { type: DataTypes8.DATEONLY, allowNull: false },
    title: { type: DataTypes8.STRING(255), allowNull: false },
    subtitle: { type: DataTypes8.STRING(255), allowNull: true },
    done: { type: DataTypes8.BOOLEAN, allowNull: false, defaultValue: false },
    sort_order: { type: DataTypes8.INTEGER, allowNull: false, defaultValue: 0 }
  },
  baseModelOptions(SequelizeConnection.main, "glow_trackers")
);
var GlowHabitModel = class extends Model8 {
};
GlowHabitModel.init(
  {
    ...baseColumns(),
    title: { type: DataTypes8.STRING(255), allowNull: false },
    done: { type: DataTypes8.BOOLEAN, allowNull: false, defaultValue: false },
    week_dots: {
      type: DataTypes8.JSONB,
      allowNull: false,
      defaultValue: [false, false, false, false, false, false, false]
    },
    sort_order: { type: DataTypes8.INTEGER, allowNull: false, defaultValue: 0 }
  },
  baseModelOptions(SequelizeConnection.main, "glow_habits")
);
var GlowReminderModel = class extends Model8 {
};
GlowReminderModel.init(
  {
    ...baseColumns(),
    title: { type: DataTypes8.STRING(255), allowNull: false },
    done: { type: DataTypes8.BOOLEAN, allowNull: false, defaultValue: false },
    sort_order: { type: DataTypes8.INTEGER, allowNull: false, defaultValue: 0 }
  },
  baseModelOptions(SequelizeConnection.main, "glow_reminders")
);

// apps/modules/glow-today/service.ts
var todayIso = () => (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
var findOrCreateSafe = async (model, where, defaults) => {
  const [row, created] = await model.findOrCreate({
    where,
    defaults: { ...where, ...defaults }
  });
  return { row, created };
};
var ensureDefaults = async (date) => {
  await findOrCreateSafe(
    GlowPreferenceModel,
    { profile_key: "default" },
    {
      locale: "EN",
      is_dark: false,
      water_goal: 8,
      fitness_goal: 4,
      selected_day_id: "sat"
    }
  );
  await findOrCreateSafe(
    GlowDailyLogModel,
    { log_date: date },
    {
      water_glasses: 0,
      mood: "Okay",
      energy: 3
    }
  );
};
var updateById = async (model, id, patch, label) => {
  const row = await model.findByPk(id);
  if (!row) throw new NotFoundError(`${label} not found`);
  await row.update(patch);
  return row.get({ plain: true });
};
var softDeleteById = async (model, id, label) => {
  const row = await model.findByPk(id);
  if (!row) throw new NotFoundError(`${label} not found`);
  await row.update({ deleted: true });
  return { id, deleted: true };
};
var GlowTodayService = {
  getBootstrap: async (date = todayIso()) => {
    await ensureDefaults(date);
    const [pref, dailyLog, schedules, trackers, habits, reminders] = await Promise.all([
      GlowPreferenceModel.findOne({ where: { profile_key: "default" } }),
      GlowDailyLogModel.findOne({ where: { log_date: date } }),
      GlowScheduleModel.findAll({ where: { log_date: date }, order: [["sort_order", "ASC"], ["created_on", "ASC"]] }),
      GlowTrackerModel.findAll({ where: { log_date: date }, order: [["sort_order", "ASC"], ["created_on", "ASC"]] }),
      GlowHabitModel.findAll({ order: [["sort_order", "ASC"], ["created_on", "ASC"]] }),
      GlowReminderModel.findAll({ order: [["sort_order", "ASC"], ["created_on", "ASC"]] })
    ]);
    const p = pref?.get({ plain: true });
    const d = dailyLog?.get({ plain: true });
    return {
      tabs: GLOW_TABS,
      weekDays: WEEK_DAYS,
      moodOptions: MOOD_OPTIONS,
      selectedDayId: p.selected_day_id ?? "sat",
      locale: p.locale ?? "EN",
      isDark: Boolean(p.is_dark),
      waterGoal: Number(p.water_goal ?? 8),
      fitnessGoal: Number(p.fitness_goal ?? 4),
      waterGlasses: Number(d.water_glasses ?? 0),
      mood: d.mood ?? "Okay",
      energy: Number(d.energy ?? 3),
      schedule: schedules.map((r) => {
        const v = r.get({ plain: true });
        return { id: v.id, time: v.time, title: v.title, subtitle: v.subtitle ?? void 0, done: Boolean(v.done) };
      }),
      trackers: trackers.map((r) => {
        const v = r.get({ plain: true });
        return { id: v.id, title: v.title, subtitle: v.subtitle ?? void 0, done: Boolean(v.done) };
      }),
      habits: habits.map((r) => {
        const v = r.get({ plain: true });
        return { id: v.id, title: v.title, done: Boolean(v.done), weekDots: v.week_dots };
      }),
      reminders: reminders.map((r) => {
        const v = r.get({ plain: true });
        return { id: v.id, title: v.title, done: Boolean(v.done) };
      })
    };
  },
  updatePreferences: async (patch) => {
    const { row: pref, created } = await findOrCreateSafe(
      GlowPreferenceModel,
      { profile_key: "default" },
      patch
    );
    if (!created) {
      await pref.update(patch);
    }
    return pref.get({ plain: true });
  },
  upsertDailyLog: async (patch) => {
    const logDate = patch.log_date || todayIso();
    const { row, created } = await findOrCreateSafe(
      GlowDailyLogModel,
      { log_date: logDate },
      patch
    );
    if (!created) {
      await row.update(patch);
    }
    return row.get({ plain: true });
  },
  createSchedule: async (body) => {
    const row = await GlowScheduleModel.create({
      log_date: body.log_date || todayIso(),
      time: body.time,
      title: body.title,
      subtitle: body.subtitle ?? null,
      done: false
    });
    return row.get({ plain: true });
  },
  updateSchedule: (id, patch) => updateById(GlowScheduleModel, id, patch, "Schedule"),
  deleteSchedule: (id) => softDeleteById(GlowScheduleModel, id, "Schedule"),
  createTracker: async (body) => {
    const row = await GlowTrackerModel.create({
      log_date: body.log_date || todayIso(),
      title: body.title,
      subtitle: body.subtitle ?? null,
      done: false
    });
    return row.get({ plain: true });
  },
  updateTracker: (id, patch) => updateById(GlowTrackerModel, id, patch, "Tracker"),
  deleteTracker: (id) => softDeleteById(GlowTrackerModel, id, "Tracker"),
  createHabit: async (body) => {
    const row = await GlowHabitModel.create({
      title: body.title,
      done: false,
      week_dots: [false, false, false, false, false, false, false]
    });
    return row.get({ plain: true });
  },
  updateHabit: (id, patch) => updateById(GlowHabitModel, id, patch, "Habit"),
  deleteHabit: (id) => softDeleteById(GlowHabitModel, id, "Habit"),
  createReminder: async (body) => {
    const row = await GlowReminderModel.create({
      title: body.title,
      done: false
    });
    return row.get({ plain: true });
  },
  updateReminder: (id, patch) => updateById(GlowReminderModel, id, patch, "Reminder"),
  deleteReminder: (id) => softDeleteById(GlowReminderModel, id, "Reminder")
};

// apps/modules/glow-today/handler.ts
var getBootstrap = defineEndpoint({
  run: ({ query }) => GlowTodayService.getBootstrap(query.date)
});
var updatePreferences = defineEndpoint({
  body: UpdatePreferenceSchema,
  run: ({ body }) => GlowTodayService.updatePreferences(body)
});
var upsertDailyLog = defineEndpoint({
  body: UpsertDailyLogSchema,
  run: ({ body }) => GlowTodayService.upsertDailyLog(body)
});
var createSchedule = defineEndpoint({
  body: CreateScheduleSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowTodayService.createSchedule(body)
});
var updateSchedule = defineEndpoint({
  params: IdParamSchema7,
  body: UpdateScheduleSchema,
  run: ({ params, body }) => GlowTodayService.updateSchedule(params.id, body)
});
var deleteSchedule = defineEndpoint({
  params: IdParamSchema7,
  run: ({ params }) => GlowTodayService.deleteSchedule(params.id)
});
var createTracker = defineEndpoint({
  body: CreateTrackerSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowTodayService.createTracker(body)
});
var updateTracker = defineEndpoint({
  params: IdParamSchema7,
  body: UpdateTrackerSchema,
  run: ({ params, body }) => GlowTodayService.updateTracker(params.id, body)
});
var deleteTracker = defineEndpoint({
  params: IdParamSchema7,
  run: ({ params }) => GlowTodayService.deleteTracker(params.id)
});
var createHabit = defineEndpoint({
  body: CreateHabitSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowTodayService.createHabit(body)
});
var updateHabit = defineEndpoint({
  params: IdParamSchema7,
  body: UpdateHabitSchema,
  run: ({ params, body }) => GlowTodayService.updateHabit(params.id, body)
});
var deleteHabit = defineEndpoint({
  params: IdParamSchema7,
  run: ({ params }) => GlowTodayService.deleteHabit(params.id)
});
var createReminder = defineEndpoint({
  body: CreateReminderSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowTodayService.createReminder(body)
});
var updateReminder = defineEndpoint({
  params: IdParamSchema7,
  body: UpdateReminderSchema,
  run: ({ params, body }) => GlowTodayService.updateReminder(params.id, body)
});
var deleteReminder = defineEndpoint({
  params: IdParamSchema7,
  run: ({ params }) => GlowTodayService.deleteReminder(params.id)
});

// apps/modules/glow-today/routes.ts
var glowTodayRoutes = defineModuleRoutes(GLOW_TODAY_PREFIX, (r) => {
  r.patch("/today/preferences", updatePreferences);
  r.patch("/today/daily-log", upsertDailyLog);
  r.post("/today/schedules", createSchedule);
  r.patch("/today/schedules/:id", updateSchedule);
  r.delete("/today/schedules/:id", deleteSchedule);
  r.post("/today/trackers", createTracker);
  r.patch("/today/trackers/:id", updateTracker);
  r.delete("/today/trackers/:id", deleteTracker);
  r.post("/today/habits", createHabit);
  r.patch("/today/habits/:id", updateHabit);
  r.delete("/today/habits/:id", deleteHabit);
  r.post("/today/reminders", createReminder);
  r.patch("/today/reminders/:id", updateReminder);
  r.delete("/today/reminders/:id", deleteReminder);
});

// apps/modules/glow-work/constant.ts
import { z as z10 } from "zod";
var GLOW_WORK_PREFIX = "/glow/work";
var WORK_BUCKETS = ["agenda", "carried_over", "next_7_days"];
var WORK_PRIORITIES = ["high", "medium", "low", "none"];
var CreateWorkTaskSchema = z10.object({
  bucket: z10.enum(WORK_BUCKETS).default("agenda"),
  title: z10.string().min(1).max(255),
  subtitle: z10.string().max(255).optional(),
  time: z10.string().max(16).optional(),
  dot_color: z10.string().max(16).default("#d97736"),
  priority: z10.enum(WORK_PRIORITIES).default("none"),
  due_date: z10.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
});
var UpdateWorkTaskSchema = z10.object({
  bucket: z10.enum(WORK_BUCKETS).optional(),
  title: z10.string().min(1).max(255).optional(),
  subtitle: z10.string().max(255).nullable().optional(),
  time: z10.string().max(16).nullable().optional(),
  done: z10.boolean().optional(),
  dot_color: z10.string().max(16).optional(),
  priority: z10.enum(WORK_PRIORITIES).optional()
});
var IdParamSchema8 = z10.object({
  id: z10.string().min(1).max(26)
});

// apps/modules/glow-work/model.ts
import { DataTypes as DataTypes9, Model as Model9 } from "sequelize";
var GlowWorkTaskModel = class extends Model9 {
};
GlowWorkTaskModel.init(
  {
    ...baseColumns(),
    bucket: { type: DataTypes9.STRING(24), allowNull: false, defaultValue: "agenda" },
    title: { type: DataTypes9.STRING(255), allowNull: false },
    subtitle: { type: DataTypes9.STRING(255), allowNull: true },
    time: { type: DataTypes9.STRING(16), allowNull: true },
    done: { type: DataTypes9.BOOLEAN, allowNull: false, defaultValue: false },
    dot_color: { type: DataTypes9.STRING(16), allowNull: false, defaultValue: "#d97736" },
    priority: { type: DataTypes9.STRING(16), allowNull: false, defaultValue: "none" },
    due_date: { type: DataTypes9.DATEONLY, allowNull: true },
    sort_order: { type: DataTypes9.INTEGER, allowNull: false, defaultValue: 0 }
  },
  baseModelOptions(SequelizeConnection.main, "glow_work_tasks")
);

// apps/modules/glow-work/service.ts
var GlowWorkService = {
  list: async () => {
    const rows = await GlowWorkTaskModel.findAll({
      order: [["sort_order", "ASC"], ["created_on", "ASC"]]
    });
    return rows.map((r) => r.get({ plain: true }));
  },
  create: async (body) => {
    const row = await GlowWorkTaskModel.create({
      bucket: body.bucket,
      title: body.title,
      subtitle: body.subtitle ?? null,
      time: body.time ?? null,
      done: false,
      dot_color: body.dot_color,
      priority: body.priority,
      due_date: body.due_date ?? null
    });
    return row.get({ plain: true });
  },
  update: (id, patch) => updateRecordById(GlowWorkTaskModel, id, patch, "Work task"),
  moveAllCarriedToToday: async () => {
    const [count] = await GlowWorkTaskModel.update(
      { bucket: "agenda", subtitle: "Today" },
      { where: { bucket: "carried_over" } }
    );
    return { moved: count };
  },
  remove: (id) => softDeleteRecordById(GlowWorkTaskModel, id, "Work task")
};

// apps/modules/glow-work/handler.ts
var listWorkTasks = defineEndpoint({
  run: () => GlowWorkService.list()
});
var createWorkTask = defineEndpoint({
  body: CreateWorkTaskSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => GlowWorkService.create(body)
});
var updateWorkTask = defineEndpoint({
  params: IdParamSchema8,
  body: UpdateWorkTaskSchema,
  run: ({ params, body }) => GlowWorkService.update(params.id, body)
});
var moveAllCarriedToToday = defineEndpoint({
  run: () => GlowWorkService.moveAllCarriedToToday()
});
var deleteWorkTask = defineEndpoint({
  params: IdParamSchema8,
  run: ({ params }) => GlowWorkService.remove(params.id)
});

// apps/modules/glow-work/routes.ts
var glowWorkRoutes = defineModuleRoutes(GLOW_WORK_PREFIX, (r) => {
  r.get("/tasks", listWorkTasks);
  r.post("/tasks", createWorkTask);
  r.post("/tasks/move-carried", moveAllCarriedToToday);
  r.patch("/tasks/:id", updateWorkTask);
  r.delete("/tasks/:id", deleteWorkTask);
});

// apps/modules/invitations/constant.ts
import { z as z11 } from "zod";
var INVITATION_PREFIX = "/invitations";
var INVITATION_STATUSES = ["draft", "published", "expired"];
var EVENT_TYPES = ["akad", "resepsi", "lainnya"];
var ATTENDANCE_TYPES = ["hadir", "tidak", "ragu"];
var PersonSchema = z11.object({
  name: z11.string().min(1).max(120),
  nickname: z11.string().min(1).max(60),
  photo: z11.string().max(500).default(""),
  parents: z11.string().max(255).default("")
});
var WeddingEventSchema = z11.object({
  type: z11.enum(EVENT_TYPES),
  title: z11.string().min(1).max(120),
  date: z11.string().min(1).max(32),
  startTime: z11.string().min(1).max(16),
  endTime: z11.string().max(16).default(""),
  venue: z11.string().min(1).max(160),
  address: z11.string().min(1).max(350),
  mapUrl: z11.string().max(500).default(""),
  lat: z11.number().optional(),
  lng: z11.number().optional()
});
var GalleryItemSchema = z11.object({
  url: z11.string().min(1).max(500),
  caption: z11.string().max(200).optional()
});
var LoveStoryItemSchema = z11.object({
  date: z11.string().min(1).max(60),
  title: z11.string().min(1).max(120),
  description: z11.string().min(1).max(500),
  image: z11.string().max(500).optional()
});
var GiftAccountSchema = z11.object({
  bank: z11.string().min(1).max(60),
  accountNumber: z11.string().min(1).max(60),
  accountName: z11.string().min(1).max(120)
});
var InvitationDataSchema = z11.object({
  couple: z11.object({
    groom: PersonSchema,
    bride: PersonSchema
  }),
  events: z11.array(WeddingEventSchema).min(1),
  gallery: z11.array(GalleryItemSchema).default([]),
  loveStory: z11.array(LoveStoryItemSchema).optional(),
  gifts: z11.array(GiftAccountSchema).optional(),
  qris: z11.string().max(500).optional(),
  giftAddress: z11.string().max(350).optional(),
  music: z11.object({
    url: z11.string().max(500),
    title: z11.string().max(120)
  }).optional(),
  cover: z11.object({
    image: z11.string().max(500),
    tagline: z11.string().min(1).max(160)
  }),
  features: z11.object({
    rsvp: z11.boolean(),
    wishes: z11.boolean(),
    countdown: z11.boolean(),
    gift: z11.boolean()
  }),
  copy: z11.object({
    opening: z11.string().max(800).optional(),
    closing: z11.string().max(800).optional(),
    quote: z11.string().max(800).optional()
  }).optional()
});
var ThemeTokensSchema = z11.object({
  bg: z11.string().max(64).optional(),
  surface: z11.string().max(64).optional(),
  surfaceMuted: z11.string().max(64).optional(),
  ink: z11.string().max(64).optional(),
  muted: z11.string().max(64).optional(),
  accent: z11.string().max(64).optional(),
  accentSoft: z11.string().max(64).optional(),
  onAccent: z11.string().max(64).optional(),
  border: z11.string().max(64).optional(),
  radius: z11.string().max(32).optional(),
  fontDisplay: z11.string().max(160).optional(),
  fontBody: z11.string().max(160).optional()
});
var SlugParamSchema = z11.object({
  slug: z11.string().min(2).max(120).regex(/^[a-z0-9-]+$/)
});
var IdParamSchema9 = z11.object({
  id: z11.string().min(1).max(26)
});
var UpsertInvitationSchema = z11.object({
  slug: z11.string().min(2).max(120).regex(/^[a-z0-9-]+$/),
  templateId: z11.string().min(1).max(64).default("floral-classic"),
  status: z11.enum(INVITATION_STATUSES).default("draft"),
  expiresAt: z11.string().nullable().optional(),
  data: InvitationDataSchema,
  theme: ThemeTokensSchema.default({})
});
var CreateRsvpSchema = z11.object({
  guestName: z11.string().trim().min(1).max(120),
  attendance: z11.enum(ATTENDANCE_TYPES),
  guestCount: z11.number().int().min(1).max(20).default(1),
  message: z11.string().trim().max(500).optional(),
  website: z11.string().max(0).optional()
  // honeypot
});
var CreateWishSchema = z11.object({
  name: z11.string().trim().min(1).max(120),
  message: z11.string().trim().min(2).max(500),
  website: z11.string().max(0).optional()
  // honeypot
});

// apps/modules/invitations/model.ts
import { DataTypes as DataTypes10, Model as Model10 } from "sequelize";
var InvitationModel = class extends Model10 {
};
InvitationModel.init(
  {
    ...baseColumns(),
    user_id: { type: DataTypes10.STRING(26), allowNull: false },
    slug: { type: DataTypes10.STRING(120), allowNull: false },
    template_id: {
      type: DataTypes10.STRING(64),
      allowNull: false,
      defaultValue: "floral-classic"
    },
    status: {
      type: DataTypes10.STRING(16),
      allowNull: false,
      defaultValue: "draft"
    },
    expires_at: { type: DataTypes10.DATE, allowNull: true },
    data: { type: DataTypes10.JSONB, allowNull: false, defaultValue: {} },
    theme: { type: DataTypes10.JSONB, allowNull: false, defaultValue: {} }
  },
  baseModelOptions(SequelizeConnection.main, "invitations")
);
var InvitationRsvpModel = class extends Model10 {
};
InvitationRsvpModel.init(
  {
    ...baseColumns(),
    invitation_id: { type: DataTypes10.STRING(26), allowNull: false },
    guest_name: { type: DataTypes10.STRING(120), allowNull: false },
    attendance: {
      type: DataTypes10.STRING(16),
      allowNull: false,
      defaultValue: "hadir"
    },
    guest_count: { type: DataTypes10.SMALLINT, allowNull: false, defaultValue: 1 },
    message: { type: DataTypes10.TEXT, allowNull: true }
  },
  baseModelOptions(SequelizeConnection.main, "invitation_rsvps")
);
var InvitationWishModel = class extends Model10 {
};
InvitationWishModel.init(
  {
    ...baseColumns(),
    invitation_id: { type: DataTypes10.STRING(26), allowNull: false },
    name: { type: DataTypes10.STRING(120), allowNull: false },
    message: { type: DataTypes10.TEXT, allowNull: false },
    is_hidden: { type: DataTypes10.BOOLEAN, allowNull: false, defaultValue: false }
  },
  baseModelOptions(SequelizeConnection.main, "invitation_wishes")
);

// apps/modules/invitations/service.ts
var mapInvitation = (row) => {
  const v = row.get({ plain: true });
  return {
    id: String(v.id),
    userId: String(v.user_id),
    slug: String(v.slug),
    templateId: String(v.template_id),
    status: String(v.status),
    expiresAt: v.expires_at ? new Date(String(v.expires_at)).toISOString() : null,
    data: v.data,
    theme: v.theme ?? {},
    createdAt: new Date(String(v.created_on)).toISOString(),
    updatedAt: new Date(String(v.modified_on)).toISOString()
  };
};
var mapRsvp = (row) => {
  const v = row.get({ plain: true });
  return {
    id: String(v.id),
    invitationId: String(v.invitation_id),
    guestName: String(v.guest_name),
    attendance: String(v.attendance),
    guestCount: Number(v.guest_count),
    message: v.message ? String(v.message) : void 0,
    createdAt: new Date(String(v.created_on)).toISOString()
  };
};
var mapWish = (row) => {
  const v = row.get({ plain: true });
  return {
    id: String(v.id),
    invitationId: String(v.invitation_id),
    name: String(v.name),
    message: String(v.message),
    isHidden: Boolean(v.is_hidden),
    createdAt: new Date(String(v.created_on)).toISOString()
  };
};
var InvitationService = {
  getPublicBySlug: async (slug) => {
    const row = await InvitationModel.findOne({ where: { slug } });
    if (!row) throw new NotFoundError("Undangan tidak ditemukan");
    const invitation = mapInvitation(row);
    const wishes = await InvitationWishModel.findAll({
      where: { invitation_id: invitation.id, is_hidden: false },
      order: [["created_on", "DESC"]],
      limit: 50
    });
    return {
      invitation,
      wishes: wishes.map(mapWish)
    };
  },
  listByUser: async (userId) => {
    const rows = await InvitationModel.findAll({
      where: { user_id: userId },
      order: [["modified_on", "DESC"]]
    });
    return rows.map(mapInvitation);
  },
  getById: async (id) => {
    const row = await InvitationModel.findByPk(id);
    if (!row) throw new NotFoundError("Undangan tidak ditemukan");
    return mapInvitation(row);
  },
  create: async (userId, payload) => {
    const existing = await InvitationModel.findOne({ where: { slug: payload.slug } });
    if (existing) {
      throw new ConflictError(`Slug '${payload.slug}' sudah digunakan`);
    }
    const row = await InvitationModel.create({
      user_id: userId,
      slug: payload.slug,
      template_id: payload.templateId,
      status: payload.status,
      expires_at: payload.expiresAt ? new Date(payload.expiresAt) : null,
      data: payload.data,
      theme: payload.theme
    });
    return mapInvitation(row);
  },
  update: async (id, payload) => {
    const row = await InvitationModel.findByPk(id);
    if (!row) throw new NotFoundError("Undangan tidak ditemukan");
    await row.update({
      ...payload.slug !== void 0 ? { slug: payload.slug } : {},
      ...payload.templateId !== void 0 ? { template_id: payload.templateId } : {},
      ...payload.status !== void 0 ? { status: payload.status } : {},
      ...payload.expiresAt !== void 0 ? { expires_at: payload.expiresAt ? new Date(payload.expiresAt) : null } : {},
      ...payload.data !== void 0 ? { data: payload.data } : {},
      ...payload.theme !== void 0 ? { theme: payload.theme } : {}
    });
    return mapInvitation(row);
  },
  submitRsvp: async (slug, body) => {
    if (body.website) throw new BadRequestError("Invalid submission");
    const inv = await InvitationModel.findOne({ where: { slug } });
    if (!inv) throw new NotFoundError("Undangan tidak ditemukan");
    const row = await InvitationRsvpModel.create({
      invitation_id: inv.getDataValue("id"),
      guest_name: body.guestName,
      attendance: body.attendance,
      guest_count: body.guestCount,
      message: body.message ?? null
    });
    return mapRsvp(row);
  },
  listWishes: async (slug) => {
    const inv = await InvitationModel.findOne({ where: { slug } });
    if (!inv) throw new NotFoundError("Undangan tidak ditemukan");
    const rows = await InvitationWishModel.findAll({
      where: { invitation_id: inv.getDataValue("id"), is_hidden: false },
      order: [["created_on", "DESC"]],
      limit: 50
    });
    return rows.map(mapWish);
  },
  submitWish: async (slug, body) => {
    if (body.website) throw new BadRequestError("Invalid submission");
    const inv = await InvitationModel.findOne({ where: { slug } });
    if (!inv) throw new NotFoundError("Undangan tidak ditemukan");
    const row = await InvitationWishModel.create({
      invitation_id: inv.getDataValue("id"),
      name: body.name,
      message: body.message,
      is_hidden: false
    });
    return mapWish(row);
  }
};

// apps/modules/invitations/handler.ts
var DEFAULT_USER_ID = "01JUSERSEED000000000000001";
var getPublicInvitation = defineEndpoint({
  params: SlugParamSchema,
  run: ({ params }) => InvitationService.getPublicBySlug(params.slug)
});
var listMyInvitations = defineEndpoint({
  run: ({ user }) => InvitationService.listByUser(user?.id ?? DEFAULT_USER_ID)
});
var getInvitationById = defineEndpoint({
  params: IdParamSchema9,
  run: ({ params }) => InvitationService.getById(params.id)
});
var createInvitation = defineEndpoint({
  body: UpsertInvitationSchema,
  status: http_status_default.CREATED,
  run: ({ user, body }) => InvitationService.create(user?.id ?? DEFAULT_USER_ID, body)
});
var updateInvitation = defineEndpoint({
  params: IdParamSchema9,
  body: UpsertInvitationSchema.partial(),
  run: ({ params, body }) => InvitationService.update(params.id, body)
});
var submitRsvp = defineEndpoint({
  params: SlugParamSchema,
  body: CreateRsvpSchema,
  status: http_status_default.CREATED,
  run: ({ params, body }) => InvitationService.submitRsvp(params.slug, body)
});
var listWishes = defineEndpoint({
  params: SlugParamSchema,
  run: ({ params }) => InvitationService.listWishes(params.slug)
});
var submitWish = defineEndpoint({
  params: SlugParamSchema,
  body: CreateWishSchema,
  status: http_status_default.CREATED,
  run: ({ params, body }) => InvitationService.submitWish(params.slug, body)
});

// apps/modules/invitations/routes.ts
var invitationRoutes = defineModuleRoutes(INVITATION_PREFIX, (r) => {
  r.get("/public/:slug", getPublicInvitation);
  r.post("/public/:slug/rsvp", submitRsvp);
  r.get("/public/:slug/wishes", listWishes);
  r.post("/public/:slug/wishes", submitWish);
  r.get("/", listMyInvitations);
  r.post("/", createInvitation);
  r.get("/:id", getInvitationById);
  r.patch("/:id", updateInvitation);
});

// apps/modules/items/constant.ts
import { z as z12 } from "zod";
var ITEM_STATUS_VALUES = [
  "inbox",
  "active",
  "parked",
  "reference",
  "done",
  "archived"
];
var ITEM_TYPE_VALUES = [
  "note",
  "idea",
  "project",
  "learning",
  "decision",
  "task"
];
var ItemStatusSchema = z12.enum(ITEM_STATUS_VALUES);
var ItemTypeSchema = z12.enum(ITEM_TYPE_VALUES);
var CreateItemSchema = z12.object({
  title: z12.string().trim().min(1, "Title is required"),
  content: z12.string().nullable().optional(),
  domainId: z12.string().uuid().nullable().optional(),
  parentId: z12.string().uuid().nullable().optional(),
  type: ItemTypeSchema.optional(),
  status: ItemStatusSchema.optional(),
  nextMicroStep: z12.string().nullable().optional(),
  tags: z12.array(z12.string()).optional(),
  metadata: z12.record(z12.unknown()).optional()
});
var UpdateItemSchema = CreateItemSchema.partial();
var ListItemsQuerySchema = z12.object({
  status: ItemStatusSchema.optional(),
  domainId: z12.string().uuid().optional(),
  type: ItemTypeSchema.optional()
});
var ItemIdParamSchema = z12.object({
  id: z12.string().uuid("Invalid item id")
});
var ItemContextQuerySchema = z12.object({
  maxDepth: z12.coerce.number().int().min(1).max(20).default(5)
});

// apps/modules/items/service.ts
import { and as and2, desc as desc2, eq as eq2, sql as sql4 } from "drizzle-orm";
var ItemsService = {
  list: async (filters = {}) => {
    const conditions = [];
    if (filters.status) {
      conditions.push(eq2(items.status, filters.status));
    }
    if (filters.domainId) {
      conditions.push(eq2(items.domainId, filters.domainId));
    }
    if (filters.type) {
      conditions.push(eq2(items.type, filters.type));
    }
    return db.select().from(items).where(conditions.length > 0 ? and2(...conditions) : void 0).orderBy(desc2(items.createdAt));
  },
  create: async (data) => {
    const [created] = await db.insert(items).values({
      title: data.title,
      content: data.content ?? null,
      domainId: data.domainId ?? null,
      parentId: data.parentId ?? null,
      type: data.type ?? "note",
      status: data.status ?? "inbox",
      nextMicroStep: data.nextMicroStep ?? null,
      tags: data.tags ?? [],
      metadata: data.metadata ?? {}
    }).returning();
    return created;
  },
  findOrFail: async (id) => {
    const [item] = await db.select().from(items).where(eq2(items.id, id)).limit(1);
    if (!item) {
      throw new NotFoundError(`Item ${id} not found`);
    }
    return item;
  },
  update: async (id, data) => {
    await ItemsService.findOrFail(id);
    const [updated] = await db.update(items).set({
      ...data,
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq2(items.id, id)).returning();
    if (!updated) {
      throw new NotFoundError(`Item ${id} not found`);
    }
    return updated;
  },
  remove: async (id) => {
    await ItemsService.findOrFail(id);
    await db.delete(items).where(eq2(items.parentId, id));
    await db.delete(items).where(eq2(items.id, id));
    return { id, deleted: true };
  },
  getContextTree: async (itemId, maxDepth = 5) => {
    const result = await db.execute(sql4`
            WITH RECURSIVE context_chain AS (
                SELECT
                    id,
                    domain_id AS "domainId",
                    parent_id AS "parentId",
                    title,
                    content,
                    type,
                    status,
                    next_micro_step AS "nextMicroStep",
                    tags,
                    metadata,
                    created_at AS "createdAt",
                    updated_at AS "updatedAt",
                    0 AS depth
                FROM rayeearc.items
                WHERE id = ${itemId}::uuid

                UNION ALL

                SELECT
                    p.id,
                    p.domain_id AS "domainId",
                    p.parent_id AS "parentId",
                    p.title,
                    p.content,
                    p.type,
                    p.status,
                    p.next_micro_step AS "nextMicroStep",
                    p.tags,
                    p.metadata,
                    p.created_at AS "createdAt",
                    p.updated_at AS "updatedAt",
                    c.depth + 1 AS depth
                FROM rayeearc.items p
                INNER JOIN context_chain c ON c."parentId" = p.id
                WHERE c.depth < ${maxDepth}
            )
            SELECT * FROM context_chain
            ORDER BY depth DESC
        `);
    const rows = result.rows;
    if (rows.length === 0) {
      throw new NotFoundError(`Item ${itemId} not found`);
    }
    return rows;
  }
};

// apps/modules/items/handler.ts
var listItems = defineEndpoint({
  query: ListItemsQuerySchema,
  run: ({ query }) => ItemsService.list(query)
});
var getItem = defineEndpoint({
  params: ItemIdParamSchema,
  run: ({ params }) => ItemsService.findOrFail(params.id)
});
var getItemContext = defineEndpoint({
  params: ItemIdParamSchema,
  query: ItemContextQuerySchema,
  run: ({ params, query }) => ItemsService.getContextTree(params.id, query.maxDepth)
});
var createItem = defineEndpoint({
  body: CreateItemSchema,
  status: http_status_default.CREATED,
  run: ({ body }) => ItemsService.create(body)
});
var updateItem = defineEndpoint({
  params: ItemIdParamSchema,
  body: UpdateItemSchema,
  run: ({ params, body }) => ItemsService.update(params.id, body)
});
var deleteItem = defineEndpoint({
  params: ItemIdParamSchema,
  run: ({ params }) => ItemsService.remove(params.id)
});

// apps/modules/items/routes.ts
var itemsRoutes = defineModuleRoutes("/items", (r) => {
  r.get("/", listItems);
  r.get("/:id", getItem);
  r.get("/:id/context", getItemContext);
  r.post("/", createItem);
  r.patch("/:id", updateItem);
  r.delete("/:id", deleteItem);
});

// apps/modules/system/constant.ts
var SYSTEM_PATHS = {
  ROOT: "/",
  HEALTH: "/health"
};
var SYSTEM_INFO = {
  SERVICE_NAME: "rayeearc-api",
  WELCOME_MESSAGE: "Welcome to RayeeArc API"
};

// apps/modules/system/service.ts
var SystemService = {
  getWelcome: () => SYSTEM_INFO.WELCOME_MESSAGE,
  getHealth: async () => {
    let database = "disconnected";
    try {
      await SequelizeConnection.main.authenticate();
      database = "connected";
    } catch {
      database = "disconnected";
    }
    return {
      service: SYSTEM_INFO.SERVICE_NAME,
      ok: true,
      database
    };
  }
};

// apps/modules/system/handler.ts
var getWelcome = defineEndpoint({
  run: () => SystemService.getWelcome()
});
var getHealth = defineEndpoint({
  run: () => SystemService.getHealth()
});

// apps/modules/system/routes.ts
var systemRoutes = defineModuleRoutes("/", (r) => {
  r.get(SYSTEM_PATHS.ROOT, getWelcome);
  r.get(SYSTEM_PATHS.HEALTH, getHealth);
});

// apps/router/glow-bootstrap.ts
var formatShortDate = (iso) => {
  if (!iso) return "";
  const d = new Date(String(iso));
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};
var getGlowBootstrap = defineEndpoint({
  run: async ({ query }) => {
    const [
      today,
      workRows,
      calendarRows,
      groceries,
      selfCareRoutines,
      fitnessRows,
      notebookRows,
      money,
      dailyLogs
    ] = await Promise.all([
      GlowTodayService.getBootstrap(query.date),
      GlowWorkService.list(),
      GlowCalendarService.list(),
      GlowGroceriesService.listAll(),
      GlowSelfCareService.listRoutines(),
      GlowFitnessService.list(),
      GlowNotebookService.list(),
      GlowMoneyService.summary(),
      GlowDailyLogModel.findAll()
    ]);
    const mapWork = (r) => ({
      id: String(r.id),
      title: String(r.title),
      subtitle: r.subtitle ?? void 0,
      time: r.time ?? void 0,
      done: Boolean(r.done),
      dotColor: String(r.dot_color ?? "#d97736"),
      priority: String(r.priority ?? "none"),
      dueDate: r.due_date ?? void 0
    });
    const workTasks = workRows.filter((r) => r.bucket === "agenda").map(mapWork);
    const carriedOverTasks = workRows.filter((r) => r.bucket === "carried_over").map(mapWork);
    const next7DaysTasks = workRows.filter((r) => r.bucket === "next_7_days").map(mapWork);
    const calendarEvents = calendarRows.map((r) => ({
      id: String(r.id),
      date: String(r.event_date),
      title: String(r.title),
      color: r.color ?? void 0
    }));
    const groceryLists = groceries.lists.map((l) => ({
      id: String(l.id),
      title: String(l.title),
      subtitle: l.subtitle ?? void 0,
      items: Array.isArray(l.items) ? l.items.map((it) => ({
        id: String(it.id),
        name: String(it.name),
        qty: it.qty ?? void 0,
        done: Boolean(it.done)
      })) : []
    }));
    const mealPlan = {};
    for (const m of groceries.meals) {
      mealPlan[String(m.plan_date)] = {
        firstMeal: m.first_meal ?? void 0,
        lunch: m.lunch ?? void 0,
        dinner: m.dinner ?? void 0,
        extras: Array.isArray(m.extras) ? m.extras : []
      };
    }
    const mappedRoutines = selfCareRoutines.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      steps: Array.isArray(r.steps) ? r.steps.map((s) => ({
        id: String(s.id),
        title: String(s.title),
        note: s.note ?? void 0,
        toBuy: Boolean(s.to_buy),
        doneOn: Array.isArray(s.done_on) ? s.done_on : []
      })) : []
    }));
    const selfCareDayTags = {};
    for (const log of dailyLogs) {
      const v = log.get({ plain: true });
      if (v.self_care_day_tag) {
        selfCareDayTags[String(v.log_date)] = String(v.self_care_day_tag);
      }
    }
    const fitnessWorkouts = fitnessRows.map((w) => ({
      id: String(w.id),
      date: String(w.workout_date),
      activity: String(w.activity),
      time: String(w.time),
      lengthMin: Number(w.length_min ?? 30),
      note: w.note ?? void 0,
      done: Boolean(w.done)
    }));
    const notebookPages = notebookRows.map((p) => ({
      id: String(p.id),
      category: String(p.category || "General"),
      title: String(p.title),
      content: String(p.content ?? ""),
      updatedAt: formatShortDate(p.modified_on)
    }));
    const moneyExpenses = money.expenses.map((e) => ({
      id: String(e.id),
      amount: Number(e.amount),
      note: e.note ?? void 0,
      date: String(e.expense_date),
      category: String(e.category)
    }));
    const moneyBills = money.bills.map((b) => ({
      id: String(b.id),
      title: String(b.title),
      amount: Number(b.amount),
      category: String(b.category),
      dueDate: String(b.due_date)
    }));
    const moneyIncomes = money.incomes.map((i) => ({
      id: String(i.id),
      source: String(i.source),
      amount: Number(i.amount),
      date: String(i.income_date)
    }));
    const fitnessItems = fitnessWorkouts.map((w) => ({
      id: w.id,
      title: w.activity,
      meta: `${w.time} \xB7 ${w.lengthMin} min`,
      done: w.done
    }));
    const todayKey = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const selfCareItems = mappedRoutines.map((r) => ({
      id: r.id,
      title: r.title,
      doneCount: r.steps.filter((s) => s.doneOn.includes(todayKey)).length,
      totalCount: r.steps.length
    }));
    return {
      ...today,
      workTasks,
      carriedOverTasks,
      next7DaysTasks,
      calendarEvents,
      groceryLists,
      mealPlan,
      selfCareRoutines: mappedRoutines,
      selfCareDayTags,
      fitnessWorkouts,
      fitnessItems,
      selfCareItems,
      notebookPages,
      moneyExpenses,
      moneyBills,
      moneyIncomes
    };
  }
});

// apps/router/index.ts
var MODULES = [
  systemRoutes,
  invitationRoutes,
  itemsRoutes,
  agentRoutes,
  glowTodayRoutes,
  glowWorkRoutes,
  glowCalendarRoutes,
  glowGroceriesRoutes,
  glowSelfCareRoutes,
  glowFitnessRoutes,
  glowNotebookRoutes,
  glowMoneyRoutes
];
var Router = (app2) => {
  for (const mw of coreMiddlewares()) {
    app2.use("*", mw);
  }
  app2.get("/glow/bootstrap", getGlowBootstrap);
  for (const mod of MODULES) {
    app2.route(mod.prefix, mod.router);
  }
  app2.notFound((c) => c.json(fail("Route not found"), http_status_default.NOT_FOUND));
  app2.onError((err, c) => handleEndpointError(c, err));
};

// app.ts
var app = new Hono2();
Router(app);
var app_default = {
  port: CONFIG.port,
  fetch: app.fetch
};

// apps/vercel.ts
var config = {
  runtime: "nodejs"
};
var handler = handle(app);
var GET = handler;
var POST = handler;
var PUT = handler;
var PATCH = handler;
var DELETE = handler;
var OPTIONS = handler;
export {
  DELETE,
  GET,
  OPTIONS,
  PATCH,
  POST,
  PUT,
  config
};
