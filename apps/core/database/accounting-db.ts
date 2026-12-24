import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { databases } from "../../config/databases";
import * as accountingSchema from "./accounting-schema";

const cfg = databases.main;
const targetSchema =
    (typeof Bun !== "undefined" ? Bun.env.PG_SCHEMA : process.env.PG_SCHEMA)?.trim() || "";

const globalForPool = globalThis as unknown as { __accountingPgPool?: Pool };

const pool =
    globalForPool.__accountingPgPool ??
    (cfg.url
        ? new Pool({
              connectionString: cfg.url,
              ssl: cfg.ssl ? cfg.dialectOptions.ssl : undefined,
              max: 5,
              idleTimeoutMillis: 20000,
              connectionTimeoutMillis: 30000,
              keepAlive: true,
              ...(targetSchema ? { options: `-c search_path=${targetSchema}` } : {}),
          })
        : new Pool({
              host: cfg.host,
              port: cfg.port,
              user: cfg.username,
              password: cfg.password,
              database: cfg.database,
              ssl: cfg.ssl ? cfg.dialectOptions.ssl : undefined,
              max: 5,
              idleTimeoutMillis: 20000,
              connectionTimeoutMillis: 30000,
              keepAlive: true,
              ...(targetSchema ? { options: `-c search_path=${targetSchema}` } : {}),
          }));

if (!globalForPool.__accountingPgPool) {
    pool.on("error", (err) => {
        console.error("[accounting-db] idle pool client error:", err.message);
    });
    globalForPool.__accountingPgPool = pool;
}

export const accountingDb = drizzle(pool, { schema: accountingSchema });

export * from "./accounting-schema";
