import * as z from "zod";
import { eq, and, like } from "drizzle-orm";
import { createTRPCRouter, publicProcedure } from "../create-context";
import { db } from "../../db";
import { items } from "../../db/schema";
import { extractProductInfo } from "../../services/gemini";

export const itemsRouter = createTRPCRouter({
  extractFromImage: publicProcedure
    .input(z.object({ imageBase64: z.string().min(10) }))
    .mutation(async ({ input }) => {
      try {
        console.log("[Extract] Starting extraction, image size:", input.imageBase64.length);
        
        if (!input.imageBase64.startsWith("data:image")) {
          throw new Error("Invalid image format");
        }
        
        const result = await extractProductInfo(input.imageBase64);
        console.log("[Extract] Success:", { 
          hasName: !!result.product_name, 
          hasCategory: !!result.category, 
          hasDate: !!result.expiration_date 
        });
        
        return result;
      } catch (error) {
        console.error("[Extract] Error:", error);
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        throw new Error(`Failed to extract product information: ${errorMessage}`);
      }
    }),

  create: publicProcedure
    .input(
      z.object({
        productName: z.string().min(1).max(200),
        category: z.enum(["Dairy", "Snacks", "Beverages", "Bakery", "Frozen", "Produce", "Meat", "Household", "Other"]),
        expirationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        imageUrl: z.string().min(10),
      })
    )
    .mutation(async ({ input }) => {
      try {
        console.log("[Create] Starting item creation:", {
          productName: input.productName,
          category: input.category,
          expirationDate: input.expirationDate,
          imageSize: input.imageUrl.length
        });
        
        const expiryDate = new Date(input.expirationDate);
        if (isNaN(expiryDate.getTime())) {
          throw new Error("Invalid expiration date");
        }

        const id = `item_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const now = new Date().toISOString();

        await db.insert(items).values({
          id,
          productName: input.productName.trim(),
          category: input.category,
          expirationDate: input.expirationDate,
          imageUrl: input.imageUrl,
          status: "active",
          notified3Days: false,
          notified2Days: false,
          createdAt: now,
          updatedAt: now,
        });

        console.log("[Create] Success, ID:", id);
        return { id, success: true };
      } catch (error) {
        console.error("[Create] Error:", error);
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        throw new Error(`Failed to create item: ${errorMessage}`);
      }
    }),

  list: publicProcedure
    .input(
      z.object({
        category: z.string().optional(),
        status: z.enum(["active", "sold", "discarded", "expired"]).optional(),
        expiringInDays: z.number().optional(),
        search: z.string().optional(),
      })
    )
    .query(async ({ input }) => {
      try {
        console.log("[List] Fetching items with filters:", input);
        
        let query = db.select().from(items);

        const conditions: any[] = [];

        if (input.category && input.category !== "all") {
          conditions.push(eq(items.category, input.category));
        }

        if (input.status) {
          conditions.push(eq(items.status, input.status));
        }

        if (input.search && input.search.trim()) {
          conditions.push(like(items.productName, `%${input.search.trim()}%`));
        }

        if (conditions.length > 0) {
          query = query.where(and(...conditions)) as any;
        }

        let allItems = await query;
        console.log("[List] Retrieved", allItems.length, "items");

        if (input.expiringInDays !== undefined) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);

          allItems = allItems.filter((item) => {
            const expiryDate = new Date(item.expirationDate);
            expiryDate.setHours(0, 0, 0, 0);
            
            const diffTime = expiryDate.getTime() - today.getTime();
            const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            return daysLeft >= 0 && daysLeft <= input.expiringInDays!;
          });
          
          console.log("[List] After expiry filter:", allItems.length, "items");
        }

        return allItems.sort((a, b) => {
          return new Date(a.expirationDate).getTime() - new Date(b.expirationDate).getTime();
        });
      } catch (error) {
        console.error("[List] Error:", error);
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        throw new Error(`Failed to list items: ${errorMessage}`);
      }
    }),

  getById: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      try {
        const result = await db.select().from(items).where(eq(items.id, input.id));
        if (result.length === 0) {
          throw new Error("Item not found");
        }
        return result[0];
      } catch (error) {
        console.error("Get item error:", error);
        throw new Error("Failed to get item");
      }
    }),

  update: publicProcedure
    .input(
      z.object({
        id: z.string(),
        productName: z.string().min(1).max(200).optional(),
        category: z.enum(["Dairy", "Snacks", "Beverages", "Bakery", "Frozen", "Produce", "Meat", "Household", "Other"]).optional(),
        expirationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        status: z.enum(["active", "sold", "discarded", "expired"]).optional(),
      })
    )
    .mutation(async ({ input }) => {
      try {
        console.log("[Update] Updating item:", input.id);
        
        const { id, ...updates } = input;
        
        if (updates.expirationDate) {
          const expiryDate = new Date(updates.expirationDate);
          if (isNaN(expiryDate.getTime())) {
            throw new Error("Invalid expiration date");
          }
        }
        
        const cleanedUpdates: any = {};
        if (updates.productName) cleanedUpdates.productName = updates.productName.trim();
        if (updates.category) cleanedUpdates.category = updates.category;
        if (updates.expirationDate) cleanedUpdates.expirationDate = updates.expirationDate;
        if (updates.status) cleanedUpdates.status = updates.status;
        
        await db
          .update(items)
          .set({
            ...cleanedUpdates,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(items.id, id));

        console.log("[Update] Success");
        return { success: true };
      } catch (error) {
        console.error("[Update] Error:", error);
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        throw new Error(`Failed to update item: ${errorMessage}`);
      }
    }),

  delete: publicProcedure
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ input }) => {
      try {
        console.log("[Delete] Deleting item:", input.id);
        
        const existing = await db.select().from(items).where(eq(items.id, input.id));
        if (existing.length === 0) {
          throw new Error("Item not found");
        }
        
        await db.delete(items).where(eq(items.id, input.id));
        
        console.log("[Delete] Success");
        return { success: true };
      } catch (error) {
        console.error("[Delete] Error:", error);
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        throw new Error(`Failed to delete item: ${errorMessage}`);
      }
    }),

  stats: publicProcedure.query(async () => {
    try {
      console.log("[Stats] Calculating statistics");
      
      const allItems = await db.select().from(items).where(eq(items.status, "active"));

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      let totalActive = 0;
      let expiringIn7Days = 0;
      let expiringIn3Days = 0;
      let expiringIn2Days = 0;

      allItems.forEach((item) => {
        totalActive++;
        
        const expiryDate = new Date(item.expirationDate);
        expiryDate.setHours(0, 0, 0, 0);
        
        const diffTime = expiryDate.getTime() - today.getTime();
        const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        if (daysLeft >= 0 && daysLeft <= 7) {
          expiringIn7Days++;
        }
        if (daysLeft >= 0 && daysLeft <= 3) {
          expiringIn3Days++;
        }
        if (daysLeft >= 0 && daysLeft <= 2) {
          expiringIn2Days++;
        }
      });

      const stats = {
        totalActive,
        expiringIn7Days,
        expiringIn3Days,
        expiringIn2Days,
      };
      
      console.log("[Stats] Success:", stats);
      return stats;
    } catch (error) {
      console.error("[Stats] Error:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      throw new Error(`Failed to get stats: ${errorMessage}`);
    }
  }),
});
