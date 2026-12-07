/* AI photo check — which AI service the monitoring photo is sent to.
   Empty endpoint = demo mode (a colour check done on the phone, no AI service).

   Google Gemini (free tier), on Cloudflare Workers — cloudflare-worker/src/index.js:
     endpoint: 'https://ataman-ai-scan.ethelzeta57.workers.dev/api/scan-tree-photo'
   Google Gemini (free tier), on Netlify — netlify/functions/scan-tree-photo.mjs:
     endpoint: 'https://ataman-ai-scan.netlify.app/api/scan-tree-photo'
   ChatGPT (OpenAI), after deploying functions/openai-scan.js:
     endpoint: 'https://asia-southeast1-saplink-f4721.cloudfunctions.net/scanTreePhotoOpenAI'
   Claude (Anthropic), after deploying the scanTreePhoto function in functions/index.js:
     endpoint: 'https://asia-southeast1-saplink-f4721.cloudfunctions.net/scanTreePhoto'
*/
window.ATAMAN_AI_CONFIG = {
  endpoint: 'https://ataman-ai-scan.ethelzeta57.workers.dev/api/scan-tree-photo',   // Google Gemini (free tier) on Cloudflare Workers
};
