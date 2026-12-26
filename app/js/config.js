// Google sign-in for Drive sync. Paste the OAuth client ID here (see GOOGLE_DRIVE.md).
// Leave it empty to keep everything on this device only. The client ID is not a secret.
export const GOOGLE_CLIENT_ID = '215384241970-s5qo13jgredb126r33tl8tjpkbnm850p.apps.googleusercontent.com';   // project miu-techo, client "Miu Techo web"

// Miu's AI notes on the summary page (DeepSeek). The API key is not here: it lives in js/secret.js, which git ignores (see ai.js).
// Model names DeepSeek lists (GET https://api.deepseek.com/models, 2026-11): deepseek-flash, deepseek-v4-pro.
export const DEEPSEEK_MODEL = 'deepseek-flash';
export const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';
