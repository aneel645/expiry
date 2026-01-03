import { isValidYYYYMMDD } from "@/lib/date";

export const EXPIRY_CATEGORIES = [
  "Dairy",
  "Snacks",
  "Beverages",
  "Bakery",
  "Frozen",
  "Produce",
  "Meat",
  "Household",
  "Other",
] as const;

export type ExpiryCategory = (typeof EXPIRY_CATEGORIES)[number];

export type PollinationsExtractResult = {
  product_name: string | null;
  category: ExpiryCategory | null;
  expiry_date: string | null;
};

export function normalizeExtractResult(input: unknown): PollinationsExtractResult {
  const fallback: PollinationsExtractResult = {
    product_name: null,
    category: null,
    expiry_date: null,
  };

  if (!input || typeof input !== "object") return fallback;

  const obj = input as Record<string, unknown>;
  const product_name = typeof obj.product_name === "string" && obj.product_name.trim() ? obj.product_name.trim() : null;

  const categoryRaw = typeof obj.category === "string" ? obj.category.trim() : "";
  const category = (EXPIRY_CATEGORIES as readonly string[]).includes(categoryRaw)
    ? (categoryRaw as ExpiryCategory)
    : null;

  const expiryRaw = typeof obj.expiry_date === "string" ? obj.expiry_date.trim() : "";
  const expiry_date = expiryRaw && isValidYYYYMMDD(expiryRaw) ? expiryRaw : null;

  return { product_name, category, expiry_date };
}

function coerceExtractPayload(input: unknown): unknown {
  if (!input || typeof input !== "object") return input;
  const obj = input as Record<string, unknown>;

  const directKeys = typeof obj.product_name === "string" || typeof obj.category === "string" || typeof obj.expiry_date === "string";
  if (directKeys) return obj;

  const choices = obj.choices;
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === "object") {
    const choice0 = choices[0] as Record<string, unknown>;
    const msg = choice0.message;
    if (msg && typeof msg === "object") {
      const content = (msg as Record<string, unknown>).content;
      if (typeof content === "string") {
        try {
          return JSON.parse(content);
        } catch {
          return content;
        }
      }
      return msg;
    }
    const text = choice0.text;
    if (typeof text === "string") {
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    }
  }

  const data = obj.data;
  if (data && typeof data === "object") return data;

  return obj;
}

export async function extractFromImagePollinations(params: {
  imageDataUrl: string;
  model?: "openai" | "openai-fast";
  timeoutMs?: number;
}): Promise<PollinationsExtractResult> {
  const { imageDataUrl, model = "openai", timeoutMs = 25000 } = params;

  const endpoints = [
    "https://text.pollinations.ai/openai?json=true",
    "https://text.pollinations.ai/openai",
  ] as const;

  const systemPrompt = "Always respond strictly in raw JSON format with no additional commentary.";
  const userPrompt =
    "You are a vision extraction system. Return ONLY valid JSON with keys: product_name, category, expiry_date. " +
    "category must be one of: Dairy, Snacks, Beverages, Bakery, Frozen, Produce, Meat, Household, Other or null. " +
    "expiry_date must be YYYY-MM-DD or null. If uncertain, set null. Do not include any extra keys or commentary. " +
    "Analyze this product photo and extract product_name, category, expiry_date. If the date is not clearly visible, return null for expiry_date.";

  const cleanedDataUrl = imageDataUrl.replace(/\s+/g, "");

  if (!cleanedDataUrl.startsWith("data:image/")) {
    console.warn("[Pollinations] imageDataUrl does not look like a data URL; expected data:image/...;base64,...");
  }

  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const payload = {
      model,
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: [
            { type: "text", text: userPrompt },
            { type: "image_url", image_url: { url: cleanedDataUrl } },
          ],
        },
      ],
      max_tokens: 500,
    };

    const tryOnce = async (endpoint: string) => {
      console.log(
        "[Pollinations] POST",
        endpoint,
        "model:",
        model,
        "dataUrlChars:",
        cleanedDataUrl.length,
        "dataUrlPrefix:",
        cleanedDataUrl.slice(0, 30)
      );

      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const text = await res.text();
      console.log("[Pollinations] status:", res.status, "bodyPreview:", text.slice(0, 500));

      if (!res.ok) {
        let extra = "";
        try {
          const errJson = JSON.parse(text) as unknown;
          extra = " " + JSON.stringify(errJson).slice(0, 500);
        } catch {
          extra = text ? " " + text.slice(0, 300) : "";
        }
        throw new Error(`Pollinations error ${res.status}${extra}`);
      }

      return text;
    };

    let text: string | null = null;
    let lastError: unknown = null;

    for (const endpoint of endpoints) {
      try {
        text = await tryOnce(endpoint);
        break;
      } catch (e) {
        lastError = e;
        console.warn("[Pollinations] attempt failed for", endpoint, e);
      }
    }

    if (text == null) {
      throw lastError instanceof Error ? lastError : new Error("Pollinations request failed");
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      console.error("[Pollinations] JSON parse failed:", e, "rawPreview:", text.slice(0, 800));
      throw new Error("AI response was not valid JSON");
    }

    const coerced = coerceExtractPayload(parsed);
    console.log("[Pollinations] coercedPayloadType:", typeof coerced);
    return normalizeExtractResult(coerced);
  } finally {
    clearTimeout(t);
  }
}
