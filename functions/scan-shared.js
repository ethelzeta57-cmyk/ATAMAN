// Shared by the Claude (index.js) and ChatGPT (openai-scan.js) photo scans: reply format and instructions
// Fixed reply format (structured output) so the app can rely on it
export const RESULT_SCHEMA = {
  type: "object",
  properties: {
    condition: { type: "string", enum: ["healthy", "needs-care", "critical", "dead"] },
    confidence: { type: "number" },
    photoQuality: { type: "string", enum: ["good", "unclear", "not_a_tree"] },
    summary: { type: "string" },
    findings: { type: "array", items: { type: "string" } },
    careSteps: { type: "array", items: { type: "string" } },
  },
  required: ["condition", "confidence", "photoQuality", "summary", "findings", "careSteps"],
  additionalProperties: false,
};

export const SYSTEM = `You assess the health of young native trees and saplings in reforestation sites in Samar, Philippines,
from a single field photo taken by a caretaker. Judge only what is visible: leaf colour (yellowing, browning),
spots or lesions, wilting, pests or holes, broken branches or bark damage, and whether the tree looks dead.
Pick the closest condition: "healthy", "needs-care", "critical" or "dead". Give a confidence from 0 to 1.
If the photo is blurry, too dark, or does not show a tree, set photoQuality accordingly, lower the confidence,
and say what kind of photo to retake. Keep findings and care steps short, plain and practical for a field caretaker
(at most 4 each). You are giving a suggestion that the caretaker will confirm, not a final diagnosis.`;
