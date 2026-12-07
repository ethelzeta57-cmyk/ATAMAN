// ATAMAN — AI plant-health scan for monitoring photos.
//
// POST JSON { image: <base64 JPEG>, mediaType: "image/jpeg", species?, treeId?, notes? }
// Header   Authorization: Bearer <Firebase ID token of the signed-in caretaker>
// Returns  { condition, confidence, photoQuality, summary, findings[], careSteps[] }
//
// The Anthropic API key is a Firebase secret (never shipped to the app):
//   firebase functions:secrets:set ANTHROPIC_API_KEY
// Deploy:  firebase deploy --only functions
import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import Anthropic from "@anthropic-ai/sdk";
import { RESULT_SCHEMA, SYSTEM } from "./scan-shared.js";

initializeApp();
const ANTHROPIC_API_KEY = defineSecret("ANTHROPIC_API_KEY");

// ChatGPT (OpenAI) version of the same scan — deploy whichever one you have a key for
export { scanTreePhotoOpenAI } from "./openai-scan.js";

export const scanTreePhoto = onRequest(
  { secrets: [ANTHROPIC_API_KEY], region: "asia-southeast1", cors: true, memory: "512MiB", timeoutSeconds: 60 },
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

    const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY.value() });
    try {
      const response = await client.beta.messages.create({
        model: "claude-opus-5-5",
        max_tokens: 2000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium", format: { type: "json_schema", schema: RESULT_SCHEMA } },
        system: SYSTEM,
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: image } },
            { type: "text", text: `Tree: ${String(species).slice(0, 80) || "unknown species"} ${String(treeId).slice(0, 40)}\nCaretaker notes: ${String(notes).slice(0, 500) || "none"}\nAssess this tree's health.` },
          ],
        }],
      });

      if (response.stop_reason === "refusal") { res.status(422).json({ error: "The photo could not be assessed" }); return; }
      const text = response.content.filter(b => b.type === "text").map(b => b.text).join("");
      const result = JSON.parse(text);
      result.confidence = Math.max(0, Math.min(1, Number(result.confidence) || 0));
      res.json(result);
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) { res.status(429).json({ error: "Busy, try again shortly" }); return; }
      if (err instanceof Anthropic.APIError) { console.error("Anthropic API error", err.status, err.message); res.status(502).json({ error: "AI service error" }); return; }
      console.error("scanTreePhoto failed", err);
      res.status(500).json({ error: "Scan failed" });
    }
  },
);

// Secure server-side user deletion (admin only)
export { deleteUserAccount } from "./delete-user.js";
