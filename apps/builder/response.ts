import { CONFIG } from "../config";
import type { ApiResponse, PaginationQuery } from "./types";

export const buildResponse = <T = unknown>({
    status = "success",
    error_message = null,
    data = null,
    meta,
}: {
    status?: "success" | "error";
    error_message?: string | null;
    data?: T | null;
    meta?: Record<string, unknown>;
}): ApiResponse<T> => {
    const payload: ApiResponse<T> = {
        status,
        error_message,
        data,
        version: CONFIG.version,
    };
    if (meta) payload.meta = meta;
    return payload;
};

export const ok = <T>(data: T, meta?: Record<string, unknown>) =>
    buildResponse<T>({ status: "success", data, meta });

export const paginated = <T>(items: T[], total: number, pagination: PaginationQuery) =>
    buildResponse<T[]>({
        status: "success",
        data: items,
        meta: {
            page: pagination.page,
            limit: pagination.limit,
            total,
            total_pages: Math.ceil(total / Math.max(pagination.limit, 1)),
        },
    });

export const fail = (error_message: string, details?: unknown) =>
    buildResponse({
        status: "error",
        error_message,
        data: details ?? null,
    });

const escapeHtml = (text: string): string =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const formatWibDate = (date = new Date()): string => {
    const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return (
        `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())} ` +
        `${pad(wib.getUTCHours())}:${pad(wib.getUTCMinutes())}:${pad(wib.getUTCSeconds())}`
    );
};

const extractErrorDetails = (error: unknown): { message: string; stack: string } => {
    if (error instanceof Error) {
        return {
            message: error.message || error.name || "Tidak diketahui",
            stack: error.stack ?? "",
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

export const ErrorCatch = async ({
    error,
    code,
    path,
    method,
}: {
    error: unknown;
    code: number;
    path?: string;
    method?: string;
}): Promise<void> => {
    const prefix = method && path ? `[${method} ${path}]` : "[API]";
    console.error(`${prefix} Error ${code}:`, error);

    const envSource = (
        typeof Bun !== "undefined" ? Bun.env : process.env
    ) as Record<string, string | undefined>;
    const botToken = envSource.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = envSource.TELEGRAM_CHAT_ID?.trim();
    if (!botToken || !chatId) return;

    try {
        const dateLog = formatWibDate();
        const { message, stack } = extractErrorDetails(error);

        let telegramMessage = `<b>🚨 ERROR ALERT</b>\n`;
        telegramMessage += `━━━━━━━━━━━━━━━━━━━━\n`;
        telegramMessage += `📱 <b>App Name:</b> <code>RAYEEARC API GATEWAY</code>\n`;
        telegramMessage += `🌐 <b>Env:</b> <code>${escapeHtml(CONFIG.env || "development")}</code>\n`;
        telegramMessage += `🕒 <b>Time:</b> <code>${dateLog}</code>\n`;
        telegramMessage += `🔢 <b>Code:</b> <code>${code}</code>\n`;
        if (method || path) {
            telegramMessage += `🔗 <b>Endpoint:</b> <code>${escapeHtml(`${method ?? ""} ${path ?? ""}`.trim())}</code>\n`;
        }
        telegramMessage += `❌ <b>Message:</b> <code>${escapeHtml(message)}</code>\n`;

        if (stack) {
            const trimmedStack = stack.length > 2500 ? `${stack.slice(0, 2500)}...` : stack;
            telegramMessage += `📦 <b>Payload Data:</b>\n<pre>${escapeHtml(trimmedStack)}</pre>\n`;
        }

        telegramMessage += `━━━━━━━━━━━━━━━━━━━━`;

        const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                chat_id: chatId,
                text: telegramMessage,
                parse_mode: "HTML",
            }),
        });

        if (!res.ok) {
            console.error("Telegram send error:", res.status, await res.text().catch(() => ""));
        }
    } catch (err) {
        console.error("Telegram send error:", err instanceof Error ? err.message : err);
    }
};
