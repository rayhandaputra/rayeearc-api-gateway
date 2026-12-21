import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { DB_CONFIG } from "../../config/databases";
import * as schema from "./schema";

const sql = neon(DB_CONFIG.url);

export const db = drizzle(sql, { schema });

export * from "./schema";
