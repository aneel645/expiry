import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import * as schema from "./schema";
import { join } from "path";
import { existsSync, mkdirSync } from "fs";

const dbDir = join(process.cwd(), ".data");
if (!existsSync(dbDir)) {
  mkdirSync(dbDir, { recursive: true });
}

const sqlite = new Database(join(dbDir, "expiry-watch.db"));

sqlite.exec(`
  CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    product_name TEXT NOT NULL,
    category TEXT NOT NULL,
    expiration_date TEXT NOT NULL,
    image_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    notified_3_days INTEGER NOT NULL DEFAULT 0,
    notified_2_days INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    id TEXT PRIMARY KEY,
    recipients TEXT NOT NULL,
    reminder_days TEXT NOT NULL DEFAULT '[3,2]',
    notify_time TEXT NOT NULL DEFAULT '09:00',
    timezone TEXT NOT NULL DEFAULT 'America/New_York',
    updated_at TEXT NOT NULL
  );
`);

const existingSettings = sqlite.prepare("SELECT * FROM settings WHERE id = 'default'").get();
if (!existingSettings) {
  sqlite.prepare(`
    INSERT INTO settings (id, recipients, reminder_days, notify_time, timezone, updated_at)
    VALUES ('default', '[]', '[3,2]', '09:00', 'America/New_York', datetime('now'))
  `).run();
}

export const db = drizzle(sqlite, { schema });
