// ATAMAN — AI plant-health scan using ChatGPT (OpenAI). Same request and reply as scanTreePhoto (Claude),
// so the app can use either one by pointing its endpoint at it.
//
// POST JSON { image: <base64 JPEG>, mediaType: "image/jpeg", species?, treeId?, notes? }
// Header   Authorization: Bearer <Firebase ID token of the signed-in user>
// Returns  { condition, confidence, photoQuality, summary, findings[], careSteps[] }
//
// Setup (once):
//   firebase functions:secrets:set OPENAI_API_KEY        (paste your OpenAI API key, starts with "sk-")
//   firebase deploy --only functions:scanTreePhotoOpenAI
// Optional: choose another vision model with   OPENAI_MODEL=<model>   in functions/.env
import { onRequest } from "firebase-functions/v2/https";
import { defineSecret, defineString } from "firebase-functions/params";
import { getAuth } from "firebase-admin/auth";
import OpenAI from "openai";
import { RESULT_SCHEMA, SYSTEM } from "./scan-shared.js";

const OPENAI_API_KEY = defineSecret("OPENAI_API_KEY");
const OPENAI_MODEL = defineString("OPENAI_MODEL", { default: "gpt-4o-mini" });

export const scanTreePhotoOpenAI = onRequest(
  { secrets: [OPENAI_API_KEY], region: "asia-southeast1", cors: true, memory: "512MiB", timeoutSeconds: 60 },
  async (req, res) => {
    if (req.method !== "POST") { res.status(405).json({ error: "POST only" }); return; }

    // Only signed-in ATAMAN users may use the scan (it costs money per photo)
    const token = (req.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    try { await getAuth().verifyIdToken(token); }
    catch { res.status(401).json({ error: "Sign in required" }); return; }

    const { image, mediaType = "image/jpeg", species = "", treeId = "", notes = "" } = req.body || {};
    if (typeof image !== "string" || image.length < 100 || image.length > 8_000_000) {
      res.status(400).json({ error: "A JPEG photo (base64) is required" }); return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(mediaType)) {
      res.status(400).json({ error: "Unsupported image type" }); return;
    }

    const client = new OpenAI({ apiKey: OPENAI_API_KEY.value() });
    try {
      const completion = await client.chat.completions.create({
        model: OPENAI_MODEL.value(),
        max_tokens: 1200,
        response_format: { type: "json_schema", json_schema: { name: "tree_health", strict: true, schema: RESULT_SCHEMA } },
        messages: [
          { role: "system", content: SYSTEM },
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: `data:${mediaType};base64,${image}`, detail: "low" } },
              { type: "text", text: `Tree: ${String(species).slice(0, 80) || "unknown species"} ${String(treeId).slice(0, 40)}\nCaretaker notes: ${String(notes).slice(0, 500) || "none"}\nAssess this tree's health.` },
            ],
          },
        ],
      });

      const message = completion.choices?.[0]?.message;
      if (!message || message.refusal) { res.status(422).json({ error: "The photo could not be assessed" }); return; }
      const result = JSON.parse(message.content || "{}");
      result.confidence = Math.max(0, Math.min(1, Number(result.confidence) || 0));
      res.json(result);
    } catch (err) {
      if (err instanceof OpenAI.RateLimitError) { res.status(429).json({ error: "Busy, try again shortly" }); return; }
      if (err instanceof OpenAI.APIError) { console.error("OpenAI API error", err.status, err.message); res.status(502).json({ error: "AI service error" }); return; }
      console.error("scanTreePhotoOpenAI failed", err);
      res.status(500).json({ error: "Scan failed" });
    }
  },
);
