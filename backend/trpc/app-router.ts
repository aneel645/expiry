import { createTRPCRouter } from "./create-context";
import { itemsRouter } from "./routes/items";
import { settingsRouter } from "./routes/settings";
import { notificationsRouter } from "./routes/notifications";

export const appRouter = createTRPCRouter({
  items: itemsRouter,
  settings: settingsRouter,
  notifications: notificationsRouter,
});

export type AppRouter = typeof appRouter;
