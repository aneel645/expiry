import { trpcServer } from "@hono/trpc-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import cron from "node-cron";

import { appRouter } from "./trpc/app-router";
import { createContext } from "./trpc/create-context";
import { checkAndSendNotifications } from "./services/notifications";

const app = new Hono();

app.use("*", cors({
  origin: "*",
  credentials: false,
  allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
  allowHeaders: ["Content-Type", "Authorization", "trpc-batch-mode"],
  exposeHeaders: ["Content-Type"],
}));

app.use("*", async (c, next) => {
  console.log(`[${new Date().toISOString()}] ${c.req.method} ${c.req.url}`);
  await next();
});

app.use(
  "/api/trpc/*",
  trpcServer({
    router: appRouter,
    createContext,
    onError({ error, path }) {
      console.error(`[tRPC Error] ${path}:`, error);
    },
  }),
);

app.get("/", (c) => {
  return c.json({ status: "ok", message: "ExpiryWatch API is running" });
});

app.post("/api/notify/run", async (c) => {
  try {
    console.log("Manual notification trigger...");
    const result = await checkAndSendNotifications();
    return c.json({
      success: true,
      sent: result.sent,
      errors: result.errors,
    });
  } catch (error) {
    console.error("Manual notification error:", error);
    return c.json({
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    }, 500);
  }
});

cron.schedule("0 9 * * *", async () => {
  console.log("Running scheduled expiry check...");
  const result = await checkAndSendNotifications();
  console.log(`Sent ${result.sent} notifications. Errors: ${result.errors.join(", ")}`);
});

export default app;
