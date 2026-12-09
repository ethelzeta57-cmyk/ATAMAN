// ATAMAN — AI plant-health scan using Google Gemini, hosted free on Netlify Functions
// (no Firebase Blaze plan needed). Same request and reply as the Firebase versions in /functions,
// so the app only needs its endpoint pointed here.
//
// POST JSON { image: <base64 JPEG>, mediaType: "image/jpeg", species?, treeId?, notes? }
// Header   Authorization: Bearer <Firebase ID token of the signed-in ATAMAN user>
// Returns  { condition, confidence, photoQuality, summary, findings[], careSteps[] }
//
// Netlify → Site configuration → Environment variables:
//   GEMAPI           (required) key from https://aistudio.google.com → Get API key. Not GEMINI_API_KEY:
//                    Netlify fills that name with its own AI-Gateway token, which Google rejects directly.
//   GEMINI_MODEL     (optional) default "gemini-flash-latest"
//   ALLOWED_ORIGINS  (optional) comma-separated extra sites allowed to call this
//   REQUIRE_SIGNIN   (optional) "true" = only users with a Firebase sign-in token. Default: a token is checked
//                    when sent; requests without one are accepted only from the ATAMAN sites, rate-limited
//                    (many ATAMAN accounts sign in without a Firebase session). The Gemini free tier has no
//                    billing, so the worst case is reaching the free daily limit.
import { createRemoteJWKSet, jwtVerify } from "jose";

const FIREBASE_PROJECT = "saplink-f4721";
const DEFAULT_ORIGINS = [
  "https://saplink-f4721.web.app",
  "https://saplink-f4721.firebaseapp.com",
  "https://ataman-catbalogancity.netlify.app",
  "http://localhost:5174",
];
// Fast vision models, tried in order. "thinking" off where supported — a quick answer matters more here,
// and Netlify's free plan stops a function after about 10 seconds.
const MODELS = [
  { name: "gemini-flash-lite-latest" },
  { name: "gemini-flash-latest" },
  { name: "gemini-2.5-flash-lite", thinking: { thinkingBudget: 0 } },
];
const TIME_BUDGET_MS = 9000;
const GUEST_LIMIT = 20;                 // scans per 10 minutes per device without a sign-in token
const guestHits = new Map();            // per warm instance; resets on cold start

function guestAllowed(ip) {
  const now = Date.now(), windowMs = 10 * 60 * 1000;
  const hits = (guestHits.get(ip) || []).filter(t => now - t < windowMs);
  if (hits.length >= GUEST_LIMIT) { guestHits.set(ip, hits); return false; }
  hits.push(now); guestHits.set(ip, hits);
  if (guestHits.size > 5000) guestHits.clear();
  return true;
}

// Firebase sign-in tokens are signed by Google; these are the public keys
const FIREBASE_KEYS = createRemoteJWKSet(new URL(
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));

// Gemini's response schema (OpenAPI subset): health + subject & species verification
const RESULT_SCHEMA = {
  type: "OBJECT",
  properties: {
    subjectType: { type: "STRING", enum: ["tree", "sapling", "non_tree_plant", "object", "person_or_animal", "unclear"] },
    subjectLabel: { type: "STRING" },
    speciesMatch: { type: "STRING", enum: ["match", "mismatch", "uncertain", "not_applicable"] },
    detectedSpecies: { type: "STRING" },
    speciesReason: { type: "STRING" },
    condition: { type: "STRING", enum: ["healthy", "needs-care", "critical", "dead"] },
    confidence: { type: "NUMBER" },
    photoQuality: { type: "STRING", enum: ["good", "unclear", "not_a_tree"] },
    summary: { type: "STRING" },
    findings: { type: "ARRAY", items: { type: "STRING" } },
    careSteps: { type: "ARRAY", items: { type: "STRING" } },
    // Sickness detection: every disease, pest or other problem visible in the photo
    sicknessDetected: { type: "BOOLEAN" },
    issues: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          type: { type: "STRING", enum: ["disease", "pest", "nutrient", "water", "sun", "damage", "other"] },
          severity: { type: "STRING", enum: ["mild", "moderate", "severe"] },
          evidence: { type: "STRING" },
          treatment: { type: "STRING" },
        },
        required: ["name", "type", "severity", "evidence", "treatment"],
        propertyOrdering: ["name", "type", "severity", "evidence", "treatment"],
      },
    },
  },
  required: ["subjectType", "subjectLabel", "speciesMatch", "detectedSpecies", "speciesReason", "condition", "confidence", "photoQuality", "summary", "findings", "careSteps", "sicknessDetected", "issues"],
  propertyOrdering: ["subjectType", "subjectLabel", "speciesMatch", "detectedSpecies", "speciesReason", "condition", "confidence", "photoQuality", "summary", "sicknessDetected", "issues", "findings", "careSteps"],
};

const SYSTEM = `You verify and assess field photos of native trees and saplings in reforestation sites in Samar, Philippines,
taken by a caretaker.

1. Subject verification (ALWAYS DO THIS FIRST):
Identify what is actually shown in the photo and set "subjectType":
- "tree": a mature or established tree
- "sapling": a young tree / tree seedling / reforestation sapling
- "non_tree_plant": grass, weed, ornamental flower, potted herb, vegetable, vine, or non-tree shrub
- "object": any non-living object (wall, table, phone, screen, paper, vehicle, tool, soil only, etc.)
- "person_or_animal": a person, selfie, hand without a tree, or animal
- "unclear": too blurry, dark, or obstructed to tell
Set "subjectLabel" to a short plain-English name of what is actually in the photo (e.g., "Narra sapling", "potted ornamental plant", "wooden table", "person").
If subjectType is "object", "person_or_animal", or "non_tree_plant", set photoQuality to "not_a_tree", speciesMatch to "not_applicable", detectedSpecies to "", speciesReason to a brief explanation, sicknessDetected to false, issues to [], lower confidence, and ask the caretaker to retake a photo of the actual tree.

2. Species verification (only when subjectType is "tree" or "sapling"):
If an expected tree species is provided (e.g., Narra, Molave, White Lauan, Red Lauan, Banaba, Yakal, Mahogany, Dao, Kamagong, Toog), compare the visible leaf shape, arrangement, bark, and form against that species:
- Set "speciesMatch" to "match" if the visible traits are consistent with the expected species.
- Set "speciesMatch" to "mismatch" ONLY if the visible traits clearly belong to a different tree species (e.g., compound vs simple leaves, palm vs hardwood).
- Set "speciesMatch" to "uncertain" if the sapling is too young, far away, or leaves are not clear enough to confirm species reliably.
- Set "detectedSpecies" to the most likely common name you see (or "Unknown tree" if unsure), and "speciesReason" to one short plain sentence.
If no expected species was given, set speciesMatch to "not_applicable".

3. Health & sickness assessment (when subjectType is "tree" or "sapling"):
Judge only what is visible: leaf colour (yellowing, browning), spots or lesions, wilting, pests or holes, broken branches or bark damage, and whether the tree looks dead. Pick the closest condition: "healthy", "needs-care", "critical" or "dead". Give a confidence from 0 to 1.

Sickness detection: look for visible signs of disease or other problems — fungal leaf spot, anthracnose, powdery
mildew, sooty mould, rust, leaf blight, dieback, stem or root rot, canker; insect pests (aphids, scale, mealybugs,
caterpillars or leaf-eating damage, termites, borers); nutrient deficiency (chlorosis, pale or purple leaves);
water stress (drought wilting, waterlogging); sun scorch; physical damage. For each problem you can actually see,
add one item to "issues" with its most likely common name, type, severity, the visible evidence in a few words,
and one short practical treatment a field caretaker can do. Set "sicknessDetected" to true if "issues" is not empty.
If the tree looks healthy, return "sicknessDetected": false and an empty "issues" list. Do not invent problems
that are not visible; if unsure, say "possible" in the name.

Keep findings and care steps short, plain and practical for a field caretaker (at most 3 each, one short line each; at most 3 issues). You are giving a suggestion that the caretaker will confirm, not a final diagnosis.`;

const env = name => (globalThis.Netlify?.env?.get?.(name) ?? process.env[name] ?? "").trim();

const allowedOrigins = () => [...DEFAULT_ORIGINS, ...env("ALLOWED_ORIGINS").split(",").map(s => s.trim()).filter(Boolean)];

function corsHeaders(origin) {
  const headers = { "Vary": "Origin", "Content-Type": "application/json" };
  if (origin && allowedOrigins().includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization, X-Warm";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}

async function askGemini(model, key, body, timeoutMs) {
  const payload = model.thinking ? { ...body, generationConfig: { ...body.generationConfig, thinkingConfig: model.thinking } } : body;
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.name)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export default async (req, context) => {
  const headers = corsHeaders(req.headers.get("origin"));
  const reply = (status, data) => new Response(JSON.stringify(data), { status, headers });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  // Warm-up ping from the app when the monitoring form opens: wakes this function so the real scan is quick
  if (req.headers.get("x-warm") === "1") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return reply(405, { error: "POST only" });

  // GEMAPI first: Netlify injects its own GEMINI_API_KEY (an AI-Gateway token that Google rejects directly)
  const key = env("GEMAPI") || env("GEMINI_API_KEY");
  if (!key) return reply(503, { error: "AI scan is not set up yet" });

  // Who may scan: a valid Firebase sign-in token, or (unless REQUIRE_SIGNIN) the ATAMAN website itself, rate-limited
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (token) {
    try {
      await jwtVerify(token, FIREBASE_KEYS, {
        issuer: `https://securetoken.google.com/${FIREBASE_PROJECT}`,
        audience: FIREBASE_PROJECT,
      });
    } catch {
      return reply(401, { error: "Sign in again to use the AI scan" });
    }
  } else {
    if (env("REQUIRE_SIGNIN").toLowerCase() === "true") return reply(401, { error: "Sign in required" });
    if (!allowedOrigins().includes(req.headers.get("origin") || "")) return reply(403, { error: "Not allowed" });
    const ip = context?.ip || req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "unknown";
    if (!guestAllowed(ip)) return reply(429, { error: "Too many scans, try again in a few minutes" });
  }

  let input;
  try { input = await req.json(); } catch { return reply(400, { error: "Invalid request" }); }
  const { image, mediaType = "image/jpeg", species = "", treeId = "", notes = "" } = input || {};
  if (typeof image !== "string" || image.length < 100 || image.length > 5_500_000) {
    return reply(400, { error: "A JPEG photo (base64) is required" });
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(mediaType)) {
    return reply(400, { error: "Unsupported image type" });
  }

  const body = {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{
      role: "user",
      parts: [
        { inlineData: { mimeType: mediaType, data: image } },
        { text: `Tree: ${String(species).slice(0, 80) || "unknown species"} ${String(treeId).slice(0, 40)}\nCaretaker notes: ${String(notes).slice(0, 500) || "none"}\nAssess this tree's health.` },
      ],
    }],
    generationConfig: { responseMimeType: "application/json", responseSchema: RESULT_SCHEMA, temperature: 0.2, maxOutputTokens: 1100, mediaResolution: "MEDIA_RESOLUTION_LOW" },
  };

  try {
    // A model can be briefly overloaded (503), over its free limit (429), slow, or retired (404): try the next one
    const custom = env("GEMINI_MODEL");
    const models = custom ? [{ name: custom }, ...MODELS.filter(m => m.name !== custom)] : MODELS;
    const deadline = Date.now() + TIME_BUDGET_MS;
    let res = null, usedModel = "";
    for (const [i, m] of models.entries()) {
      const left = deadline - Date.now();
      if (left < 1500) break;
      // first model gets most of the time, but leaves room for one quick retry
      const slice = i === 0 ? Math.min(left - 2500, 6000) : left;
      try {
        res = await askGemini(m, key, body, Math.max(1500, slice));
      } catch (e) {
        console.warn("Gemini model too slow, trying next", m.name, e.name);
        res = null; continue;
      }
      if (![404, 429, 500, 503].includes(res.status)) { usedModel = m.name; break; }
      console.warn("Gemini model unavailable, trying next", m.name, res.status);
    }

    if (!res || res.status === 429 || res.status === 503 || res.status === 500) return reply(503, { error: "The AI is busy right now, try again in a minute" });
    if (!res.ok) {
      const raw = await res.text();
      console.error("Gemini API error", res.status, raw.slice(0, 300));
      let reason = "", detail = "";
      try { const e = JSON.parse(raw).error || {}; reason = e.status || ""; detail = String(e.message || "").slice(0, 160); } catch {}
      return reply(502, { error: "AI service error", code: res.status, reason, detail });
    }
    const data = await res.json();
    const cand = data.candidates?.[0];
    const text = cand?.content?.parts?.map(p => p.text || "").join("") || "";
    if (data.promptFeedback?.blockReason || !text || (cand?.finishReason && !["STOP", "MAX_TOKENS"].includes(cand.finishReason))) {
      return reply(422, { error: "The photo could not be assessed" });
    }
    const result = JSON.parse(text);
    const SUBJ = ["tree", "sapling", "non_tree_plant", "object", "person_or_animal", "unclear"];
    const MATCH = ["match", "mismatch", "uncertain", "not_applicable"];
    result.subjectType = SUBJ.includes(result.subjectType) ? result.subjectType : "unclear";
    result.subjectLabel = String(result.subjectLabel || "").slice(0, 80);
    result.speciesMatch = MATCH.includes(result.speciesMatch) ? result.speciesMatch : "not_applicable";
    result.detectedSpecies = String(result.detectedSpecies || "").slice(0, 80);
    result.speciesReason = String(result.speciesReason || "").slice(0, 180);
    if (["object", "person_or_animal", "non_tree_plant"].includes(result.subjectType)) {
      result.photoQuality = "not_a_tree";
      result.speciesMatch = "not_applicable";
    }
    result.confidence = Math.max(0, Math.min(1, Number(result.confidence) || 0));
    result.findings = Array.isArray(result.findings) ? result.findings.slice(0, 3) : [];
    result.careSteps = Array.isArray(result.careSteps) ? result.careSteps.slice(0, 3) : [];
    const TYPES = ["disease", "pest", "nutrient", "water", "sun", "damage", "other"], LEVELS = ["mild", "moderate", "severe"];
    result.issues = (Array.isArray(result.issues) ? result.issues : []).slice(0, 3)
      .filter(i => i && typeof i.name === "string" && i.name.trim())
      .map(i => ({
        name: String(i.name).slice(0, 80), type: TYPES.includes(i.type) ? i.type : "other",
        severity: LEVELS.includes(i.severity) ? i.severity : "moderate",
        evidence: String(i.evidence || "").slice(0, 200), treatment: String(i.treatment || "").slice(0, 200),
      }));
    result.sicknessDetected = result.issues.length > 0;
    const CONDS = ["healthy", "needs-care", "critical", "dead"];
    const COND_LABELS = { healthy: "Healthy", "needs-care": "Needs Care", critical: "Critical", dead: "Dead" };
    result.condition = CONDS.includes(result.condition) ? result.condition : "healthy";
    if (result.photoQuality !== "not_a_tree" && result.issues.length > 0 && result.condition !== "dead") {
      const hasSevere = result.issues.some(i => i.severity === "severe");
      const moderateCount = result.issues.filter(i => i.severity === "moderate").length;
      if (hasSevere || moderateCount >= 2) {
        result.condition = "critical";
      } else if (result.condition === "healthy") {
        result.condition = "needs-care";
      }
    }
    result.healthStatusLabel = result.photoQuality === "not_a_tree" ? "" : (COND_LABELS[result.condition] || "Healthy");
    result.provider = "Google Gemini";
    result.model = usedModel;
    result.checkedAt = new Date().toISOString();
    return reply(200, result);
  } catch (err) {
    console.error("scan-tree-photo failed", err);
    return reply(500, { error: "Scan failed" });
  }
};

export const config = { path: "/api/scan-tree-photo" };
