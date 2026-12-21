import { defineConfig } from "drizzle-kit";

export default defineConfig({
    schema: "./apps/core/database/schema.ts",
    dialect: "postgresql",
    schemaFilter: ["rayeearc"],
    dbCredentials: {
        url: Bun.env.DATABASE_URL ?? process.env.DATABASE_URL!,
    },
});
