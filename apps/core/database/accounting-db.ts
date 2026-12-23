import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { databases } from "../../config/databases";
import * as accountingSchema from "./accounting-schema";

const cfg = databases.main;

const pool = cfg.url
    ? new Pool({
          connectionString: cfg.url,
          ssl: cfg.ssl ? cfg.dialectOptions.ssl : undefined,
      })
    : new Pool({
          host: cfg.host,
          port: cfg.port,
          user: cfg.username,
          password: cfg.password,
          database: cfg.database,
          ssl: cfg.ssl ? cfg.dialectOptions.ssl : undefined,
      });

export const accountingDb = drizzle(pool, { schema: accountingSchema });

export * from "./accounting-schema";
