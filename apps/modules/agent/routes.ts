import { defineModuleRoutes } from "../../builder";
import { chatWithAgent } from "./handler";

export const agentRoutes = defineModuleRoutes("/agent", (r) => {
    r.post("/chat", chatWithAgent);
});
