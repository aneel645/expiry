import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

export interface ProductExtraction {
  product_name: string | null;
  category: "Dairy" | "Snacks" | "Beverages" | "Bakery" | "Frozen" | "Produce" | "Meat" | "Household" | "Other" | null;
  expiration_date: string | null;
}

export async function extractProductInfo(imageBase64: string): Promise<ProductExtraction> {
  try {
    const model = genAI.getGenerativeModel({ 
      model: "gemini-1.5-flash",
      generationConfig: {
        temperature: 0.1,
        topP: 1,
        topK: 32,
        maxOutputTokens: 1024,
      },
    });

    const prompt = `Analyze this product image and extract information. You MUST return ONLY a valid JSON object with no markdown, no code blocks, no additional text.

Return exactly this structure:
{
  "product_name": "string or null",
  "category": "one of: Dairy, Snacks, Beverages, Bakery, Frozen, Produce, Meat, Household, Other, or null",
  "expiration_date": "YYYY-MM-DD or null"
}

Rules:
- If uncertain, use null
- Look for expiration date, best before date, use by date on packaging
- Return ONLY the JSON object, nothing else`;

    const imagePart = {
      inlineData: {
        data: imageBase64.split(",")[1] || imageBase64,
        mimeType: "image/jpeg",
      },
    };

    const result = await model.generateContent([prompt, imagePart]);
    const response = await result.response;
    let text = response.text();

    console.log("Gemini raw response:", text);

    text = text
      .replace(/```json\s*/gi, "")
      .replace(/```\s*/g, "")
      .replace(/^[^{]*/, "")
      .replace(/[^}]*$/, "")
      .trim();

    console.log("Cleaned text:", text);
    
    const parsed = JSON.parse(text) as ProductExtraction;
    
    return {
      product_name: parsed.product_name || null,
      category: parsed.category || null,
      expiration_date: parsed.expiration_date || null,
    };
  } catch (error) {
    console.error("Gemini extraction error:", error);
    console.error("Error details:", error instanceof Error ? error.message : String(error));
    return {
      product_name: null,
      category: null,
      expiration_date: null,
    };
  }
}
