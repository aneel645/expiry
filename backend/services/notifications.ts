import { eq } from "drizzle-orm";
import { db } from "../db";
import { items, settings } from "../db/schema";
import { sendExpiryNotification } from "./email";

export async function checkAndSendNotifications(): Promise<{ sent: number; errors: string[] }> {
  try {
    const settingsData = await db.select().from(settings).where(eq(settings.id, "default")).limit(1);
    
    if (settingsData.length === 0) {
      return { sent: 0, errors: ["Settings not configured"] };
    }

    const config = settingsData[0];
    const recipients = JSON.parse(config.recipients) as string[];
    const reminderDays = JSON.parse(config.reminderDays) as number[];

    if (recipients.length === 0) {
      return { sent: 0, errors: ["No recipients configured"] };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const allItems = await db.select().from(items).where(eq(items.status, "active"));

    const itemsToNotify: {
      item: any;
      daysLeft: number;
      notifyType: "3days" | "2days";
    }[] = [];

    allItems.forEach((item) => {
      const expiryDate = new Date(item.expirationDate);
      expiryDate.setHours(0, 0, 0, 0);
      
      const diffTime = expiryDate.getTime() - today.getTime();
      const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (daysLeft === 3 && !item.notified3Days && reminderDays.includes(3)) {
        itemsToNotify.push({ item, daysLeft, notifyType: "3days" });
      } else if (daysLeft === 2 && !item.notified2Days && reminderDays.includes(2)) {
        itemsToNotify.push({ item, daysLeft, notifyType: "2days" });
      }
    });

    if (itemsToNotify.length === 0) {
      return { sent: 0, errors: [] };
    }

    const notificationItems = itemsToNotify.map((n) => ({
      productName: n.item.productName,
      category: n.item.category,
      expirationDate: n.item.expirationDate,
      daysLeft: n.daysLeft,
      imageUrl: n.item.imageUrl,
    }));

    await sendExpiryNotification(recipients, notificationItems);

    for (const notifyItem of itemsToNotify) {
      const updateData: any = { updatedAt: new Date().toISOString() };
      
      if (notifyItem.notifyType === "3days") {
        updateData.notified3Days = true;
      } else if (notifyItem.notifyType === "2days") {
        updateData.notified2Days = true;
      }

      await db.update(items).set(updateData).where(eq(items.id, notifyItem.item.id));
    }

    return { sent: itemsToNotify.length, errors: [] };
  } catch (error) {
    console.error("Notification error:", error);
    return { sent: 0, errors: [error instanceof Error ? error.message : "Unknown error"] };
  }
}
