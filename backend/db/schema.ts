import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const items = sqliteTable("items", {
  id: text("id").primaryKey(),
  productName: text("product_name").notNull(),
  category: text("category").notNull(),
  expirationDate: text("expiration_date").notNull(),
  imageUrl: text("image_url").notNull(),
  status: text("status").notNull().default("active"),
  notified3Days: integer("notified_3_days", { mode: "boolean" }).notNull().default(false),
  notified2Days: integer("notified_2_days", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const settings = sqliteTable("settings", {
  id: text("id").primaryKey(),
  recipients: text("recipients").notNull(),
  reminderDays: text("reminder_days").notNull().default("[3,2]"),
  notifyTime: text("notify_time").notNull().default("09:00"),
  timezone: text("timezone").notNull().default("America/New_York"),
  updatedAt: text("updated_at").notNull(),
});

export type Item = typeof items.$inferSelect;
export type NewItem = typeof items.$inferInsert;
export type Settings = typeof settings.$inferSelect;
export type NewSettings = typeof settings.$inferInsert;
