import { useCallback, useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import createContextHook from "@nkzw/create-context-hook";
import DexieDefault, { type Table } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";

import type { ExpiryCategory } from "@/lib/pollinations";

export type ItemStatus = "active" | "sold" | "discarded" | "expired";

export type LocalItem = {
  id: string;
  productName: string;
  category: ExpiryCategory;
  expirationDate: string;
  imageUrl: string;
  status: ItemStatus;
  notified24h: boolean;
  createdAt: string;
  updatedAt: string;
};

export type LocalSettings = {
  id: "singleton";
  notificationsEnabled: boolean;
  updatedAt: string;
};

type ExportPayloadV1 = {
  version: 1;
  exportedAt: string;
  items: LocalItem[];
  settings: LocalSettings;
};

class ExpiryWatchDexie extends DexieDefault {
  items!: Table<LocalItem, string>;
  settings!: Table<LocalSettings, string>;

  constructor() {
    super("ExpiryWatch");
    this.version(1).stores({
      items: "id, expirationDate, status, updatedAt",
      settings: "id, updatedAt",
    });
  }
}

const db = Platform.OS === "web" ? new ExpiryWatchDexie() : null;

const STORAGE_KEY = "expirywatch:v1";

function nowIso(): string {
  return new Date().toISOString();
}

function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function defaultSettings(): LocalSettings {
  return {
    id: "singleton",
    notificationsEnabled: false,
    updatedAt: nowIso(),
  };
}

async function ensureSettingsRowWeb(): Promise<void> {
  if (!db) return;
  const existing = await db.settings.get("singleton");
  if (!existing) {
    await db.settings.put(defaultSettings());
  }
}

async function loadNative(): Promise<ExportPayloadV1> {
  const stored = await AsyncStorage.getItem(STORAGE_KEY);
  if (!stored) {
    return { version: 1, exportedAt: nowIso(), items: [], settings: defaultSettings() };
  }
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!parsed || typeof parsed !== "object") throw new Error("Invalid payload");
    const obj = parsed as Partial<ExportPayloadV1>;
    return {
      version: 1,
      exportedAt: nowIso(),
      items: Array.isArray(obj.items) ? (obj.items as LocalItem[]) : [],
      settings: (obj.settings as LocalSettings) ?? defaultSettings(),
    };
  } catch (e) {
    console.error("[LocalData] Native load parse error", e);
    return { version: 1, exportedAt: nowIso(), items: [], settings: defaultSettings() };
  }
}

async function saveNative(payload: ExportPayloadV1): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

export const [LocalDataProvider, useLocalData] = createContextHook(() => {
  const isWeb = Platform.OS === "web";

  const [nativeItems, setNativeItems] = useState<LocalItem[]>([]);
  const [nativeSettings, setNativeSettings] = useState<LocalSettings>(defaultSettings());
  const [nativeReady, setNativeReady] = useState<boolean>(isWeb);

  useEffect(() => {
    if (isWeb) {
      ensureSettingsRowWeb().catch((e) => console.error("[LocalData] ensureSettingsRowWeb", e));
      return;
    }

    (async () => {
      try {
        const payload = await loadNative();
        setNativeItems(payload.items);
        setNativeSettings(payload.settings);
      } finally {
        setNativeReady(true);
      }
    })().catch((e) => console.error("[LocalData] native init", e));
  }, [isWeb]);

  const webItems = useLiveQuery(async () => {
    if (!db) return [] as LocalItem[];
    const items = await db.items.toArray();
    return items;
  }, [], [] as LocalItem[]);

  const webSettings = useLiveQuery(async () => {
    if (!db) return defaultSettings();
    const s = await db.settings.get("singleton");
    return s ?? defaultSettings();
  }, [], defaultSettings());

  const items = useMemo(() => {
    return ((isWeb ? webItems : nativeItems) ?? ([] as LocalItem[])) as LocalItem[];
  }, [isWeb, nativeItems, webItems]);

  const settings = isWeb ? webSettings : nativeSettings;

  const sortedItems = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => a.expirationDate.localeCompare(b.expirationDate));
    return copy;
  }, [items]);

  const addItem = useCallback(async (input: Omit<LocalItem, "id" | "createdAt" | "updatedAt" | "notified24h">): Promise<LocalItem> => {
    const item: LocalItem = {
      id: uuid(),
      notified24h: false,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      ...input,
    };

    console.log("[LocalData] addItem", item.id);

    if (isWeb) {
      if (!db) throw new Error("DB not available");
      await db.items.put(item);
      return item;
    }

    const nextItems = [...nativeItems, item];
    const payload: ExportPayloadV1 = { version: 1, exportedAt: nowIso(), items: nextItems, settings: nativeSettings };
    setNativeItems(nextItems);
    await saveNative(payload);
    return item;
  }, [isWeb, nativeItems, nativeSettings]);

  const updateItem = useCallback(async (id: string, patch: Partial<Omit<LocalItem, "id" | "createdAt">>): Promise<void> => {
    console.log("[LocalData] updateItem", id, patch);

    if (isWeb) {
      if (!db) throw new Error("DB not available");
      const existing = await db.items.get(id);
      if (!existing) throw new Error("Item not found");
      await db.items.put({ ...existing, ...patch, updatedAt: nowIso() });
      return;
    }

    const nextItems = nativeItems.map((it) => (it.id === id ? { ...it, ...patch, updatedAt: nowIso() } : it));
    const payload: ExportPayloadV1 = { version: 1, exportedAt: nowIso(), items: nextItems, settings: nativeSettings };
    setNativeItems(nextItems);
    await saveNative(payload);
  }, [isWeb, nativeItems, nativeSettings]);

  const deleteItem = useCallback(async (id: string): Promise<void> => {
    console.log("[LocalData] deleteItem", id);

    if (isWeb) {
      if (!db) throw new Error("DB not available");
      await db.items.delete(id);
      return;
    }

    const nextItems = nativeItems.filter((it) => it.id !== id);
    const payload: ExportPayloadV1 = { version: 1, exportedAt: nowIso(), items: nextItems, settings: nativeSettings };
    setNativeItems(nextItems);
    await saveNative(payload);
  }, [isWeb, nativeItems, nativeSettings]);

  const setNotificationsEnabled = useCallback(async (enabled: boolean): Promise<void> => {
    const next: LocalSettings = { ...settings, notificationsEnabled: enabled, updatedAt: nowIso() };
    console.log("[LocalData] setNotificationsEnabled", enabled);

    if (isWeb) {
      if (!db) throw new Error("DB not available");
      await db.settings.put(next);
      return;
    }

    const payload: ExportPayloadV1 = { version: 1, exportedAt: nowIso(), items: nativeItems, settings: next };
    setNativeSettings(next);
    await saveNative(payload);
  }, [isWeb, settings, nativeItems]);

  const exportJson = useCallback(async (): Promise<string> => {
    if (isWeb) {
      if (!db) throw new Error("DB not available");
      const itemsAll = await db.items.toArray();
      const s = (await db.settings.get("singleton")) ?? defaultSettings();
      const payload: ExportPayloadV1 = { version: 1, exportedAt: nowIso(), items: itemsAll, settings: s };
      return JSON.stringify(payload, null, 2);
    }

    const payload: ExportPayloadV1 = { version: 1, exportedAt: nowIso(), items: nativeItems, settings: nativeSettings };
    return JSON.stringify(payload, null, 2);
  }, [isWeb, nativeItems, nativeSettings]);

  const importJson = useCallback(async (jsonText: string): Promise<void> => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      throw new Error("Invalid JSON");
    }

    if (!parsed || typeof parsed !== "object") throw new Error("Invalid JSON");
    const obj = parsed as Partial<ExportPayloadV1>;

    const itemsIn = Array.isArray(obj.items) ? (obj.items as LocalItem[]) : [];
    const settingsIn = (obj.settings as LocalSettings) ?? defaultSettings();

    if (isWeb) {
      if (!db) throw new Error("DB not available");
      await db.transaction("rw", db.items, db.settings, async () => {
        await db.items.clear();
        await db.settings.clear();
        await db.items.bulkPut(itemsIn);
        await db.settings.put({ ...settingsIn, id: "singleton" });
      });
      return;
    }

    setNativeItems(itemsIn);
    setNativeSettings(settingsIn);
    const payload: ExportPayloadV1 = { version: 1, exportedAt: nowIso(), items: itemsIn, settings: settingsIn };
    await saveNative(payload);
  }, [isWeb]);

  const getItemById = useCallback((id: string): LocalItem | undefined => {
    return items.find((it) => it.id === id);
  }, [items]);

  useEffect(() => {
    if (!isWeb) return;
    if (!settings.notificationsEnabled) return;

    if (typeof Notification === "undefined") {
      console.log("[LocalNotifications] Notification API not available");
      return;
    }

    const check = async () => {
      try {
        if (Notification.permission !== "granted") {
          console.log("[LocalNotifications] permission not granted:", Notification.permission);
          return;
        }

        const now = new Date();
        const msInDay = 1000 * 60 * 60 * 24;

        const candidates = items.filter((it) => it.status === "active" && !it.notified24h);
        for (const it of candidates) {
          const expiry = new Date(it.expirationDate);
          if (Number.isNaN(expiry.getTime())) continue;

          const diffMs = expiry.getTime() - now.getTime();
          if (diffMs <= msInDay && diffMs > -msInDay) {
            console.log("[LocalNotifications] firing for", it.id, it.productName, "diffMs", diffMs);

            try {
              new Notification("ExpiryWatch", {
                body: `${it.productName} expires in less than 24 hours (${it.expirationDate}).`,
              });
            } catch (e) {
              console.error("[LocalNotifications] Notification ctor failed", e);
            }

            await updateItem(it.id, { notified24h: true });
          }
        }
      } catch (e) {
        console.error("[LocalNotifications] check error", e);
      }
    };

    check();

    const interval = setInterval(() => {
      check();
    }, 5 * 60 * 1000);

    const onFocus = () => {
      console.log("[LocalNotifications] focus check");
      check();
    };

    if (typeof window !== "undefined") {
      window.addEventListener("focus", onFocus);
      window.addEventListener("visibilitychange", onFocus);
    }

    return () => {
      clearInterval(interval);
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", onFocus);
        window.removeEventListener("visibilitychange", onFocus);
      }
    };
  }, [isWeb, items, settings.notificationsEnabled, updateItem]);

  return {
    ready: nativeReady,
    items: sortedItems,
    settings,
    addItem,
    updateItem,
    deleteItem,
    getItemById,
    setNotificationsEnabled,
    exportJson,
    importJson,
  };
});
