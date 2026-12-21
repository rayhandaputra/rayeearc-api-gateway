import { z } from "zod";

export const AgentMessageSchema = z.object({
    role: z.enum(["user", "assistant", "system"]),
    content: z.string().min(1, "Message content is required"),
});

export const AgentChatSchema = z.object({
    messages: z
        .array(AgentMessageSchema)
        .min(1, "At least one message is required"),
    domainSlug: z.string().trim().min(1).optional(),
});

export type AgentChatInput = z.infer<typeof AgentChatSchema>;
