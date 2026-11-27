// AI features powered by Gemini.
// Registers three endpoints on the Express app:
//   POST /api/ai/generate-description  (admin: write a product description)
//   POST /api/ai/compare               (compare 2-3 products side by side)
//   POST /api/ai/assistant             (shopping assistant chat)
//
// The Gemini API key is read from process.env.GEMINI_API_KEY and never leaves the server.

const { GoogleGenAI } = require("@google/genai");

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const CATEGORIES = ["men", "women", "kid"];

let client = null;
const getClient = () => {
  if (!process.env.GEMINI_API_KEY) {
    const err = new Error("GEMINI_API_KEY is not set on the server");
    err.status = 503;
    throw err;
  }
  if (!client) client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
};

// Ask Gemini for text, or for JSON (parsed) when json=true.
async function askGemini(prompt, { json = false, system, temperature = 0.7 } = {}) {
  const config = { temperature };
  if (system) config.systemInstruction = system;
  if (json) config.responseMimeType = "application/json";

  const response = await getClient().models.generateContent({
    model: MODEL,
    contents: prompt,
    config,
  });

  const text = (response.text || "").trim();
  if (!json) return text;

  // Be forgiving if the model wraps JSON in ```json fences
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

// Very small in-memory rate limiter so nobody can burn through your Gemini quota.
function rateLimit({ windowMs = 60_000, max = 20 } = {}) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip;
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      return res
        .status(429)
        .json({ success: false, error: "Too many AI requests. Please wait a minute and try again." });
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const sendError = (res, err) => {
  console.error("AI error:", err.message);
  const status = err.status === 503 ? 503 : 502;
  res.status(status).json({
    success: false,
    error:
      status === 503
        ? "AI is not configured on the server."
        : "The AI service had a problem. Please try again.",
  });
};

function registerAiRoutes(app, Product) {
  app.use("/api/ai", rateLimit());

  // ---------------------------------------------------------------
  // 1. Product description generator (used by the admin panel)
  // ---------------------------------------------------------------
  app.post("/api/ai/generate-description", async (req, res) => {
    try {
      const name = String(req.body.name || "").trim().slice(0, 150);
      const category = String(req.body.category || "").trim().slice(0, 30);
      const keywords = String(req.body.keywords || "").trim().slice(0, 300);

      if (!name) {
        return res.status(400).json({ success: false, error: "Product name is required" });
      }

      const prompt =
        `Write a product description for an online clothing store.\n` +
        `Product name: ${name}\n` +
        `Category: ${category || "not specified"}\n` +
        `Keywords / details: ${keywords || "none"}\n\n` +
        `Rules: 2 to 3 sentences, around 50 words, friendly and persuasive, plain text only ` +
        `(no markdown, no bullet points, no emojis). Only mention details that are implied by ` +
        `the name or keywords above; do not invent materials, sizes or discounts.`;

      const description = await askGemini(prompt, { temperature: 0.8 });
      res.json({ success: true, description });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ---------------------------------------------------------------
  // 2. Product comparison
  // ---------------------------------------------------------------
  app.post("/api/ai/compare", async (req, res) => {
    try {
      const ids = [...new Set((req.body.ids || []).map(Number))].filter(Number.isFinite);
      if (ids.length < 2 || ids.length > 3) {
        return res
          .status(400)
          .json({ success: false, error: "Select 2 or 3 products to compare" });
      }

      const found = await Product.find({ id: { $in: ids } });
      // keep the order the user selected
      const products = ids.map((id) => found.find((p) => p.id === id)).filter(Boolean);
      if (products.length < 2) {
        return res.status(404).json({ success: false, error: "Products not found" });
      }

      const productData = products.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        price: p.new_price,
        original_price: p.old_price,
        description: p.description || "",
      }));

      const prompt =
        `You are a shopping advisor. Compare these products using ONLY the data given.\n` +
        `Do not invent specifications that are not stated or clearly implied by the name, ` +
        `category, price or description.\n\n` +
        `Products:\n${JSON.stringify(productData, null, 2)}\n\n` +
        `Return JSON in exactly this shape:\n` +
        `{\n` +
        `  "products": [ { "id": <number>, "key_features": [string, ...], "pros": [string, ...], "cons": [string, ...] } ],\n` +
        `  "recommendation": "<2-3 sentences on which one to pick and for whom>"\n` +
        `}\n` +
        `Include one entry per product, in the same order, with 2-4 short items in each list.`;

      const result = await askGemini(prompt, { json: true, temperature: 0.4 });

      res.json({
        success: true,
        products: productData,
        comparison: Array.isArray(result.products) ? result.products : [],
        recommendation: String(result.recommendation || ""),
      });
    } catch (err) {
      sendError(res, err);
    }
  });

  // ---------------------------------------------------------------
  // 3. Shopping assistant
  //    Step 1: Gemini turns the message into structured filters
  //    Step 2: we query MongoDB (so products are always real)
  //    Step 3: Gemini writes a short reply about the products we found
  // ---------------------------------------------------------------
  app.post("/api/ai/assistant", async (req, res) => {
    try {
      const message = String(req.body.message || "").trim().slice(0, 500);
      if (!message) {
        return res.status(400).json({ success: false, error: "Message is required" });
      }

      const history = (Array.isArray(req.body.history) ? req.body.history : [])
        .slice(-6)
        .map((m) => `${m.role === "user" ? "Customer" : "Assistant"}: ${String(m.text || "").slice(0, 300)}`)
        .join("\n");

      // Step 1 - extract filters
      const filterPrompt =
        `A customer is chatting with the assistant of a clothing store. The store has the ` +
        `categories: men, women, kid. Prices are in US dollars.\n\n` +
        (history ? `Conversation so far:\n${history}\n\n` : "") +
        `Latest customer message: "${message}"\n\n` +
        `Return JSON in exactly this shape:\n` +
        `{\n` +
        `  "wants_products": <true if the customer is looking for or asking about products, false for greetings or general chat>,\n` +
        `  "category": "men" | "women" | "kid" | null,\n` +
        `  "max_price": <number or null>,\n` +
        `  "min_price": <number or null>,\n` +
        `  "keywords": [<up to 4 single lowercase words describing the item type, e.g. "jacket", "shirt">]\n` +
        `}\n` +
        `Use null when the customer did not say. Do not put category words (men, women, kid) or ` +
        `generic words like "clothes" in keywords.`;

      let filters = {};
      try {
        filters = await askGemini(filterPrompt, { json: true, temperature: 0 });
      } catch (e) {
        // if parsing fails just treat it as a general chat message
        filters = { wants_products: false };
      }

      // Step 2 - query MongoDB with validated filters
      let products = [];
      if (filters.wants_products) {
        const query = { available: { $ne: false } };

        if (CATEGORIES.includes(filters.category)) query.category = filters.category;

        const priceFilter = {};
        const max = Number(filters.max_price);
        const min = Number(filters.min_price);
        if (filters.max_price != null && Number.isFinite(max)) priceFilter.$lte = max;
        if (filters.min_price != null && Number.isFinite(min)) priceFilter.$gte = min;
        if (Object.keys(priceFilter).length) query.new_price = priceFilter;

        const keywords = (Array.isArray(filters.keywords) ? filters.keywords : [])
          .map((k) => String(k).trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 4);

        if (keywords.length) {
          const regexes = keywords.map((k) => new RegExp(escapeRegex(k), "i"));
          query.$or = [{ name: { $in: regexes } }, { description: { $in: regexes } }];
        }

        products = await Product.find(query).limit(6);

        // nothing matched with the keywords? relax them and keep category + price
        if (!products.length && query.$or) {
          delete query.$or;
          products = await Product.find(query).limit(6);
        }
      }

      const productCards = products.map((p) => ({
        id: p.id,
        name: p.name,
        image: req.app.locals.fixImageUrl ? req.app.locals.fixImageUrl(req, p.image) : p.image,
        category: p.category,
        new_price: p.new_price,
        old_price: p.old_price,
      }));

      // Step 3 - write the reply
      const replyPrompt =
        (history ? `Conversation so far:\n${history}\n\n` : "") +
        `Customer: ${message}\n\n` +
        (filters.wants_products
          ? productCards.length
            ? `Products from our store that match (the ONLY products you may mention):\n` +
              `${JSON.stringify(productCards.map(({ name, category, new_price }) => ({ name, category, price: new_price })))}\n`
            : `No products in our store matched the request.\n`
          : `The customer is not asking for specific products.\n`);

      const system =
        `You are a friendly shopping assistant for a clothing store. Reply in 1-3 short sentences, ` +
        `plain text. Only mention products from the list you are given, never invent products, ` +
        `prices or availability. If nothing matched, say so and suggest the customer try a ` +
        `different category, budget or item. If the customer is just chatting, answer briefly and ` +
        `offer to help them find something to wear.`;

      const reply = await askGemini(replyPrompt, { system, temperature: 0.7 });

      res.json({ success: true, reply, products: productCards });
    } catch (err) {
      sendError(res, err);
    }
  });
}

module.exports = registerAiRoutes;
