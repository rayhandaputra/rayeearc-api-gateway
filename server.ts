import app from "./app";
import { CONFIG } from "./apps/config";

export default {
    port: CONFIG.port,
    idleTimeout: 60,
    fetch: app.fetch,
};
