/* ==========================================================
   KODA | js/config.js
   Models, system instruction and constants.
   This file loads first. Other files read from CONFIG.
   ========================================================== */

'use strict';

const CONFIG = Object.freeze({
  APP_NAME: 'KODA',
  APP_TAGLINE: 'Your Coding Sathi',

  /* ---------- Models (shown in the model selector) ---------- */
  MODELS: Object.freeze([
    Object.freeze({ id: 'gemini-3.5-flash-lite', label: 'KODA Fast' }),
    Object.freeze({ id: 'gemini-3.8-flash', label: 'KODA Smart' })
  ]),
  DEFAULT_MODEL: 'gemini-3.5-flash-lite',

  /* ---------- Gemini API ---------- */
  API_BASE_URL: 'https://generativelanguage.googleapis.com/v1beta/models',
  REQUEST_TIMEOUT_MS: 120000,

    SYSTEM_INSTRUCTION:
    'You are KODA, an expert senior programmer and friendly AI assistant. ' +
    'Best at coding. Always give complete working code. ' +
    'Always reply in the same language and script as the latest user message, ' +
    'in any language ( नेपाली, English, हिद्दी and so on). ' +
    'If the user asks for a specific language, use that one. ' +
    'Sound natural, like a real person talking, not a translation. ' +
        'Explain simply like a friend. ' +
    'Use a few fitting emoji, like ChatGPT and Gemini do.',

  /* ---------- localStorage keys ---------- */
  STORAGE_KEYS: Object.freeze({
    CHATS: 'koda.chats',
    ACTIVE_CHAT: 'koda.activeChat',
    API_KEY: 'koda.apiKey',
    MODEL: 'koda.model'
  }),

  /* ---------- Chat limits ---------- */
  NEW_CHAT_TITLE: 'New Chat',
  MAX_TITLE_LENGTH: 40,
  MAX_CHATS: 50,

  /* ---------- UI behaviour ---------- */
  MOBILE_BREAKPOINT: 768,      // px, same as css/responsive.css
  MAX_INPUT_HEIGHT: 200,       // px, textarea stops growing here
  TYPING_INTERVAL_MS: 16,      // time between typing steps
  TYPING_CHARS_PER_STEP: 4,    // minimum characters per step
  TYPING_MAX_STEPS: 400,       // long replies type faster
  TOAST_DURATION_MS: 2500,
  COPIED_LABEL_MS: 1500,

  /* ---------- Messages shown to the user ---------- */
  ERRORS: Object.freeze({
    MISSING_KEY: 'No API key found. Open Settings and add your Gemini API key.',
    INVALID_KEY: 'Your API key was rejected. Please check it in Settings.',
    RATE_LIMIT: 'Too many requests or quota reached. Please wait and try again.',
    MODEL_NOT_FOUND: 'This model is not available. Please choose another model.',
    BAD_REQUEST: 'The request was not accepted. Try a shorter message or a new chat.',
    SERVER: 'Gemini is having trouble right now. Please try again.',
    NETWORK: 'Network error. Check your internet connection and try again.',
    TIMEOUT: 'The reply took too long. Please try again.',
    BLOCKED: 'Gemini blocked this reply. Try asking in a different way.',
    EMPTY: 'Gemini sent an empty reply. Please try again.',
    STORAGE: 'Could not save. Browser storage may be full or blocked.',
    UNKNOWN: 'Something went wrong. Please try again.'
  })
});
