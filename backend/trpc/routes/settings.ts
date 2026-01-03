import * as z from "zod";
import { eq } from "drizzle-orm";
import { createTRPCRouter, publicProcedure } from "../create-context";
import { db } from "../../db";
import { settings } from "../../db/schema";

export const settingsRouter = createTRPCRouter({
  get: publicProcedure.query(async () => {
    try {
      const result = await db.select().from(settings).where(eq(settings.id, "default")).limit(1);
      
      if (result.length === 0) {
        const defaultSettings = {
          id: "default",
          recipients: JSON.stringify([]),
          reminderDays: JSON.stringify([3, 2]),
          notifyTime: "09:00",
          timezone: "America/New_York",
          updatedAt: new Date().toISOString(),
        };

        await db.insert(settings).values(defaultSettings);

        return {
          id: "default",
          recipients: [],
          reminderDays: [3, 2],
          notifyTime: "09:00",
          timezone: "America/New_York",
        };
      }

      const s = result[0];
      return {
        id: s.id,
        recipients: JSON.parse(s.recipients) as string[],
        reminderDays: JSON.parse(s.reminderDays) as number[],
        notifyTime: s.notifyTime,
        timezone: s.timezone,
      };
    } catch (error) {
      console.error("Get settings error:", error);
      throw new Error("Failed to get settings");
    }
  }),

  update: publicProcedure
    .input(
      z.object({
        recipients: z.array(z.string().email()).optional(),
        reminderDays: z.array(z.number()).optional(),
        notifyTime: z.string().optional(),
        timezone: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      try {
        const existing = await db.select().from(settings).where(eq(settings.id, "default")).limit(1);

        if (existing.length === 0) {
          await db.insert(settings).values({
            id: "default",
            recipients: JSON.stringify(input.recipients || []),
            reminderDays: JSON.stringify(input.reminderDays || [3, 2]),
            notifyTime: input.notifyTime || "09:00",
            timezone: input.timezone || "America/New_York",
            updatedAt: new Date().toISOString(),
          });
        } else {
          const updates: any = {
            updatedAt: new Date().toISOString(),
          };

          if (input.recipients !== undefined) {
            updates.recipients = JSON.stringify(input.recipients);
          }
          if (input.reminderDays !== undefined) {
            updates.reminderDays = JSON.stringify(input.reminderDays);
          }
          if (input.notifyTime !== undefined) {
            updates.notifyTime = input.notifyTime;
          }
          if (input.timezone !== undefined) {
            updates.timezone = input.timezone;
          }

          await db.update(settings).set(updates).where(eq(settings.id, "default"));
        }

        return { success: true };
      } catch (error) {
        console.error("Update settings error:", error);
        throw new Error("Failed to update settings");
      }
    }),
});
