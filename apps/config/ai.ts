const env = (typeof Bun !== "undefined" ? Bun.env : process.env) as Record<
    string,
    string | undefined
>;

export const AI_CONFIG = {
    apiKey: (env.AI_API_KEY ?? "").trim(),
    baseURL: env.AI_BASE_URL?.trim() || undefined,
    model: env.AI_MODEL?.trim() || "gpt-4o-mini",
};
