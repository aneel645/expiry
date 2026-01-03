import { createTRPCRouter, publicProcedure } from "../create-context";
import { checkAndSendNotifications } from "../../services/notifications";

export const notificationsRouter = createTRPCRouter({
  trigger: publicProcedure.mutation(async () => {
    const result = await checkAndSendNotifications();
    return result;
  }),
});
